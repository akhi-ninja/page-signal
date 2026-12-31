import { tenantLimits } from './limits.mjs';
import { restore } from './session.mjs';
import { createServer } from 'node:http';
import { randomUUID, createHash, timingSafeEqual } from 'node:crypto';
import openapi from './openapi.json' with { type: 'json' };
import { parseUpload, ParserFailure } from './parser.mjs';
import { reconcile } from '@pagesignal/submission/node';
import { ReviewSession } from '@pagesignal/review';

const MiB = 1024 * 1024;
const maxHistory = 256;
const validName = s => typeof s === 'string' && s.trim() && s.length <= 80 && !/[\x00-\x1f\x7f]/.test(s);
const digest = token => createHash('sha256').update(token).digest();

class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function requireInput(condition, message) {
  if (!condition) throw new ApiError(400, 'INVALID_INPUT', message);
}
function object(value, keys) {
  requireInput(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).every(k => keys.includes(k)), 'Invalid request object or unexpected property.');
}
function checkVersion(actual, expected) {
  requireInput(Number.isSafeInteger(expected) && expected >= 1, 'Supply the integer version from the latest snapshot.');
  if (actual !== expected) throw new ApiError(409, 'VERSION_CONFLICT', 'Reload the current submission before writing.');
}

// Reserve a decision per unresolved finding and the final approval. A failed
// capacity check must never change a local session or write a hosted record.
function reserveReview(historyLength, result) {
  const pending = result.findings.filter(f => f.status !== 'resolved').length;
  if (historyLength + pending + 1 > maxHistory) {
    throw new ApiError(409, 'HISTORY_LIMIT', 'Too little review history remains. Supply corrected files or start a smaller review.');
  }
}

function checkDecisionCapacity(state, { id, action, index }) {
  const findings = state.result.findings;
  const target = findings.find(f => f.id === id);
  if (!target || (action === 'select' && !target.allowed.includes(index)) ||
      (action === 'reopen' && !target.decision)) return; // Let the SDK reject invalid commands.
  // Selecting a component can reopen a location total or the overall total.
  // Reconcile detached evidence instead of assuming a decision closes one item.
  const decisions = new Map(findings.filter(f => f.decision).map(f => [f.id, f.decision]));
  if (action === 'reopen') decisions.delete(id);
  else decisions.set(id, { action, index, sources: target.sources });
  reserveReview(state.history.length + 1, reconcile(state.documents, decisions));
}

function configure(principals) {
  if (!Array.isArray(principals) || !principals.length) throw new TypeError('Configure at least one principal.');
  const seen = new Set();
  return principals.map(({ token, tenant, actor, readOnly = false }) => {
    if (typeof token !== 'string' || !/^[\x21-\x7e]{24,256}$/.test(token) || seen.has(token) ||
        !validName(tenant) || !validName(actor) || typeof readOnly !== 'boolean') {
      throw new TypeError('Expected unique 24–256 character bearer tokens, tenant, actor and optional readOnly boolean.');
    }
    seen.add(token);
    return { hash: digest(token), tenant, actor, readOnly };
  });
}

async function jsonBody(req, maxBytes) {
  const type = req.headers['content-type']?.split(';')[0].trim().toLowerCase();
  if (type !== 'application/json' || req.headers['content-encoding']) {
    throw new ApiError(415, 'JSON_REQUIRED', 'Send uncompressed application/json.');
  }
  const oversized = new ApiError(413, 'TOO_LARGE', 'Request exceeds the route size limit.');
  if (Number(req.headers['content-length']) > maxBytes) throw oversized;
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > maxBytes) throw oversized;
    chunks.push(chunk);
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
  } catch {
    throw new ApiError(400, 'INVALID_JSON', 'Expected valid UTF-8 JSON.');
  }
}

function file(input, scheduleOnly = false) {
  object(input, ['name', 'base64']);
  const { name, base64 } = input;
  requireInput(typeof name === 'string' && name.length <= 255 && name === name.trim() &&
    !/[\\/\x00-\x1f\x7f]/.test(name) && (scheduleOnly ? /\.(xlsx|csv)$/i : /\.(pdf|txt|xlsx|csv)$/i).test(name),
    scheduleOnly ? 'Expected an XLSX or CSV filename.' : 'Expected a PDF, TXT, XLSX or CSV filename.');
  requireInput(typeof base64 === 'string' && base64.length > 0, 'File content is required.');
  const bytes = Buffer.from(base64, 'base64');
  if (bytes.length > 5 * MiB) throw new ApiError(413, 'TOO_LARGE', 'Each file must fit in 5 MiB.');
  requireInput(bytes.toString('base64') === base64, 'Use padded standard base64 without whitespace.');
  return { name, bytes: new Uint8Array(bytes) };
}
function parse(operation) {
  try { return operation(); }
  catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(422, 'INVALID_DOCUMENT', 'Check the file format, text layer, schedule headers and values.');
  }
}

async function upload(res, kind, files) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  res.once('close', cancel);
  try {
    if (res.destroyed) cancel();
    return await parseUpload(kind, files, controller.signal);
  } catch (error) {
    if (error instanceof ParserFailure) throw new ApiError(error.status, error.code, error.message);
    throw error;
  } finally {
    res.off('close', cancel);
  }
}

async function documents(body, res) {
  requireInput(Array.isArray(body.files) && body.files.length > 0 && body.files.length <= 10, 'Supply 1–10 files.');
  return upload(res, 'documents', body.files.map(input => file(input)));
}

// Reconciliation can repeat evidence across findings, pending items and
// review history. Measure the actual wire representation, including wrappers.
function serialize(body) {
  const json = JSON.stringify(body);
  if (Buffer.byteLength(json) > 4 * MiB) {
    throw new ApiError(413, 'TOO_LARGE', 'Response exceeds 4 MiB. Try a smaller submission.');
  }
  return json;
}

function sendSerialized(res, status, json) {
  res.writeHead(status, {
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...(status === 401 ? { 'WWW-Authenticate': 'Bearer' } : {}),
    ...(status === 204 ? {} : { 'Content-Type': 'application/json; charset=utf-8' })
  });
  res.end(json);
}

function send(res, status, body) {
  sendSerialized(res, status, status === 204 ? undefined : serialize(body));
}

/** Single-process reference server for fictional data. The caller owns listen() and close(). */
export function createSubmissionServer(options) {
  return makeServer(options);
}

// The hosted adapter supplies trusted session storage. Never accept storage
// objects, snapshots or caller-selected principals in an HTTP request.
export function createHostedHandler(options, store) {
  const server = makeServer(options, store);
  return server.listeners('request')[0];
}

function makeServer({ principals, ttlMs = 900_000, maxSessions = 16, requestsPerMinute = 120, uploadsPerMinute = 20 } = {}, store) {
  const access = configure(principals);
  if (!Number.isSafeInteger(ttlMs) || ttlMs < 1 || ttlMs > 86_400_000 ||
      !Number.isSafeInteger(maxSessions) || maxSessions < 1 || maxSessions > 256) {
    throw new RangeError('Invalid session limits.');
  }
  if (![requestsPerMinute, uploadsPerMinute].every(n => Number.isSafeInteger(n) && n > 0 && n <= 10000)) {
    throw new RangeError('Invalid tenant rate limits.');
  }
  const limits = store?.limits ?? tenantLimits();
  const sessions = new Map();
  let active = 0;
  function remove(id) {
    clearTimeout(sessions.get(id)?.timer);
    sessions.delete(id);
  }
  function available(entry, tenant) {
    if (!entry || entry.tenant !== tenant || entry.expires <= Date.now()) {
      throw new ApiError(404, 'NOT_FOUND', 'Submission unavailable.');
    }
    return entry;
  }

  async function route(req, res) {
    const { method } = req;
    const { pathname, searchParams } = new URL(req.url, 'http://localhost');
    if (method === 'GET' && pathname === '/health') return send(res, 200, { ok: true });
    if (method === 'GET' && pathname === '/openapi.json') return send(res, 200, openapi);

    const token = /^Bearer ([\x21-\x7e]{24,256})$/i.exec(req.headers.authorization ?? '')?.[1];
    const hash = token && digest(token);
    const principal = hash && access.find(p => timingSafeEqual(hash, p.hash));
    if (!principal) throw new ApiError(401, 'UNAUTHORIZED', 'Valid bearer token required.');
    const { tenant, actor, readOnly } = principal;
    if (readOnly && method !== 'GET') throw new ApiError(403, 'READ_ONLY', 'Write access required.');

    const create = method === 'POST' && pathname === '/v1/submissions';
    const incoming = create || (method === 'POST' && pathname === '/v1/sov') || method === 'PUT';
    const reservation = create ? randomUUID() : undefined;
    const denied = await limits.admit(tenant, {
      id: reservation, upload: incoming, maxSessions, requestsPerMinute, uploadsPerMinute
    });
    if (denied === 'RATE_LIMIT') {
      res.setHeader('Retry-After', '60');
      throw new ApiError(429, 'RATE_LIMIT', 'Tenant rate limit reached. Retry in one minute.');
    }
    if (denied) throw new ApiError(503, 'CAPACITY', 'Tenant at session capacity.');

    if (method === 'POST' && pathname === '/v1/sov') {
      const schedule = file(await jsonBody(req, 8 * MiB), true);
      const rows = await upload(res, 'sov', [schedule]);
      return send(res, 200, { rows });
    }
    if (create) {
      const id = reservation;
      let retain = false;
      try {
        const body = await jsonBody(req, 16 * MiB);
        object(body, ['files']);
        const docs = await documents(body, res);
        const session = parse(() => new ReviewSession(docs));
        const initial = session.snapshot();
        reserveReview(initial.history.length, initial.result);
        const response = serialize({ id, ...initial });
        const expires = Date.now() + ttlMs;
        if (await limits.activate(tenant, id, expires)) {
          throw new ApiError(503, 'CAPACITY', 'Reservation expired.');
        }
        if (store) {
          // An interrupted storage write may have succeeded. Keep its lease until
          // expiry unless the store explicitly confirms no record was created.
          retain = true;
          if (!await store.create(id, tenant, expires, initial, maxSessions, actor)) {
            retain = false;
            throw new ApiError(503, 'CAPACITY', 'Server at session capacity.');
          }
        } else {
          const timer = setTimeout(() => remove(id), ttlMs).unref();
          sessions.set(id, { session, tenant, expires, timer });
          retain = true;
        }
        res.setHeader('Location', '/v1/submissions/' + id);
        return sendSerialized(res, 201, response);
      } finally {
        if (!retain) await limits.release(tenant, id);
      }
    }

    const match = /^\/v1\/submissions\/([a-f0-9-]{36})(?:\/(decisions|approve|requests|export))?$/.exec(pathname);
    if (!match) throw new ApiError(404, 'NOT_FOUND', 'Unknown resource.');
    const [, id, action] = match;
    const entry = available(store ? await store.read(id, tenant) : sessions.get(id), tenant);
    async function commit(next) {
      if (store && !await store.commit(id, entry, next, actor)) {
        throw new ApiError(409, 'VERSION_CONFLICT', 'Reload the current submission before writing.');
      }
    }
    if (method === 'GET') {
      const { session } = entry;
      if (!action) return send(res, 200, { id, ...session.snapshot() });
      if (action === 'requests') return send(res, 200, { text: session.requests() });
      if (action === 'export') {
        if (!session.snapshot().signoff) throw new ApiError(409, 'REVIEW_REQUIRED', 'Complete the current review first.');
        return send(res, 200, session.exportReviewed());
      }
    }
    if (method === 'DELETE' && !action) {
      const versions = searchParams.getAll('version');
      requireInput(versions.length === 1 && /^\d+$/.test(versions[0]), 'Supply one version query parameter.');
      checkVersion(entry.session.snapshot().version, Number(versions[0]));
      if (store) await commit(null);
      else remove(id);
      // The case has already been deleted. A failed quota update can only
      // delay slot reuse until lease expiry, not undo the deletion.
      await limits.release(tenant, id).catch(() => {});
      return send(res, 204);
    }
    const replace = method === 'PUT' && !action;
    if (!replace && !(method === 'POST' && (action === 'decisions' || action === 'approve'))) {
      throw new ApiError(405, 'METHOD_NOT_ALLOWED', 'Unsupported method for this resource.');
    }
    const body = await jsonBody(req, replace ? 16 * MiB : 32 * 1024);
    object(body, replace ? ['version', 'files'] : action === 'approve' ? ['version'] :
      ['version', 'id', 'action', 'index', 'note']);
    checkVersion(entry.session.snapshot().version, body.version);
    const docs = replace ? await documents(body, res) : null;
    // A concurrent request may have replaced or deleted this session while parsing the body.
    const { session } = available(store ? entry : sessions.get(id), tenant);
    const state = session.snapshot();
    checkVersion(state.version, body.version);
    if (state.history.length >= maxHistory) throw new ApiError(409, 'HISTORY_LIMIT', 'Start a fresh review.');
    if (action === 'approve' && state.signoff) {
      throw new ApiError(409, 'ALREADY_REVIEWED', 'This revision is already signed off.');
    }
    if (action === 'approve' && (state.pending.length || state.result.total === null)) {
      throw new ApiError(409, 'REVIEW_REQUIRED', 'Resolve pending findings first.');
    }
    let next;
    if (action === 'decisions') {
      requireInput(typeof body.id === 'string' && body.id.length &&
        ['select', 'request', 'reopen'].includes(body.action) &&
        typeof body.note === 'string' && body.note.trim() && body.note.length <= 500 &&
        (body.action === 'select' ? Number.isSafeInteger(body.index) && body.index >= 0 : body.index === undefined),
        'Expected a finding ID, action, note and a source index for selections.');
      const { action: choice, note, index } = body;
      try {
        checkDecisionCapacity(state, body);
        next = session.decide(body.id, { action: choice, note, index, reviewer: actor }, body.version);
      } catch (error) {
        if (error instanceof ApiError) throw error;
        throw new ApiError(422, 'INVALID_DECISION', 'Check the finding ID, action and allowed source index.');
      }
    } else if (replace) {
      next = parse(() => {
        reserveReview(state.history.length + 1, reconcile(docs));
        return session.replace(docs, body.version);
      });
    } else {
      next = session.approve(actor, body.version);
    }
    // Keep SDK edits and the wire-size preflight synchronous. A local handler
    // must restore the previous state before any competing request can run.
    // Hosted reads are detached and only the conditional commit makes them live.
    let response;
    try {
      response = serialize({ id, ...next });
      if (next.signoff) serialize(session.exportReviewed());
    } catch (error) {
      if (!store) entry.session = restore(state);
      throw error;
    }
    if (store) await commit(next);
    return sendSerialized(res, 200, response);
  }

  const server = createServer({ requestTimeout: 30_000 }, async (req, res) => {
    active++;
    try {
      if (active > 4) throw new ApiError(503, 'CAPACITY', 'Retry after current requests finish.');
      await route(req, res);
    } catch (error) {
      if (res.headersSent || res.destroyed) return res.destroy();
      if (!req.complete) res.setHeader('Connection', 'close');
      const failure = error instanceof ApiError ? error : new ApiError(500, 'INTERNAL', 'Unable to process request.');
      send(res, failure.status, { error: { code: failure.code, message: failure.message } });
    } finally {
      active--;
    }
  });
  server.on('close', () => { for (const id of sessions.keys()) remove(id); });
  return server;
}
