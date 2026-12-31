import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { exampleFiles } from '@pagesignal/submission';
import { createHostedHandler } from '@pagesignal/submission-api';
import { CleanupError, createDurableStore } from '@pagesignal/submission-api/durable';
import { createSubmissionClient } from '@pagesignal/submission-client';

const cases = 'submission-v1/';
const archives = 'submission-audit-v1/';
const quota = 'submission-quota-v1/';
const day = 86_400_000;
const path = id => cases + id + '.json';
const principals = [
  { tenant: 'private-tenant', actor: 'first-reviewer', token: randomUUID() },
  { tenant: 'private-tenant', actor: 'second-reviewer', token: randomUUID() },
  { tenant: 'another-tenant', actor: 'first-reviewer', token: randomUUID() }
];

// Model a private object service. Reads and writes never share mutable objects.
function objects() {
  const data = new Map();
  let version = 0;
  return {
    async read(key) { return structuredClone(data.get(key)); },
    async write(key, value, etag) {
      if (data.get(key)?.etag !== etag) return false;
      data.set(key, { value: JSON.parse(JSON.stringify(value)), etag: String(++version) });
      return true;
    },
    async remove(key, etag) {
      if (data.get(key)?.etag === etag) data.delete(key);
    },
    async *keys(prefix) {
      for (const key of [...data.keys()]) if (key.startsWith(prefix)) yield key;
    },
    values(prefix) {
      return [...data].filter(([key]) => key.startsWith(prefix)).map(([, item]) => structuredClone(item.value));
    }
  };
}

// Hold the first two reads so both handlers must write against the same version.
function collide(storage, prefix) {
  const read = storage.read;
  const gate = Promise.withResolvers();
  let timeout;
  let count = 0;
  storage.read = async key => {
    const item = await read(key);
    if (key.startsWith(prefix) && count < 2) {
      if (++count === 1) timeout = setTimeout(() => gate.reject(Error('Concurrent reads did not overlap')), 5000);
      else { clearTimeout(timeout); gate.resolve(); }
      await gate.promise;
    }
    return item;
  };
}

function clock(t) {
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  return ms => { now += ms; };
}

async function instance(t, storage, options = {}) {
  const store = createDurableStore(storage, { auditDays: 1 });
  const server = createServer(createHostedHandler({ principals, maxSessions: 1, ...options }, store));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const baseUrl = 'http://127.0.0.1:' + server.address().port;
  const clients = principals.map(({ token }) => createSubmissionClient({ baseUrl, token }));
  return { store, baseUrl, clients };
}

const full = { status: 503, code: 'CAPACITY' };
const limited = { status: 429, code: 'RATE_LIMIT' };
const stale = { status: 409, code: 'VERSION_CONFLICT' };

test('two instances contest the last slot atomically, with independent tenant capacity', async t => {
  const storage = objects();
  const { clients: [a] } = await instance(t, storage);
  const { clients: [, b, other] } = await instance(t, storage);
  collide(storage, quota);
  const race = await Promise.allSettled([a.create(exampleFiles()), b.create(exampleFiles())]);
  assert.equal(race.filter(x => x.status === 'fulfilled').length, 1);
  assert.equal(race.find(x => x.status === 'rejected').reason.code, 'CAPACITY');
  const { id, version } = race.find(x => x.status === 'fulfilled').value;
  await assert.rejects(other.get(id), { status: 404 });
  await assert.rejects(other.delete(id, version), { status: 404 });
  await other.create(exampleFiles());
  assert.equal(storage.values(cases).length, 2);
  await b.delete(id, version);
  await a.create(exampleFiles());
  await assert.rejects(other.create(exampleFiles()), full);
});

test('invalid uploads release reservations, a lost create acknowledgement retains the lease', async t => {
  const storage = objects();
  const advance = clock(t);
  const { clients: [a] } = await instance(t, storage, { ttlMs: 5000 });
  const { clients: [, b] } = await instance(t, storage, { ttlMs: 5000 });
  await assert.rejects(a.create([new File(['bad'], '../bad.csv')]), { status: 400 });
  await assert.rejects(b.create([new File(['bad'], 'bad.csv')]), { status: 422 });
  const write = storage.write;
  storage.write = async (key, ...args) => {
    if (key.startsWith(cases)) return false;
    return write(key, ...args);
  };
  await assert.rejects(a.create(exampleFiles()), full);
  assert.deepEqual(storage.values(quota)[0].sessions, {});
  storage.write = async (key, ...args) => {
    const saved = await write(key, ...args);
    if (key.startsWith(cases)) throw Error('Lost acknowledgement');
    return saved;
  };
  await assert.rejects(b.create(exampleFiles()), { status: 500 });
  storage.write = write;
  assert.equal(storage.values(cases).length, 1);
  await assert.rejects(a.create(exampleFiles()), full);
  advance(5000);
  await a.create(exampleFiles());
});

test('rolling request and upload budgets span handlers and return a retry interval', async t => {
  const storage = objects();
  const advance = clock(t);
  const options = { requestsPerMinute: 2, uploadsPerMinute: 1 };
  const { clients: [a] } = await instance(t, storage, options);
  const { clients: [, b, other], baseUrl } = await instance(t, storage, options);
  const { id, version } = await a.create(exampleFiles());
  await assert.rejects(b.readSov(exampleFiles()[2]), limited);
  await assert.rejects(b.replace(id, version, exampleFiles()), limited);
  await b.get(id);
  const response = await fetch(baseUrl + '/v1/submissions/' + id, {
    headers: { authorization: 'Bearer ' + principals[0].token }
  });
  assert.equal(response.status, 429);
  assert.equal(response.headers.get('retry-after'), '60');
  assert.equal((await response.json()).error.code, 'RATE_LIMIT');
  await other.create(exampleFiles());
  advance(59_999);
  await assert.rejects(a.get(id), limited);
  advance(1);
  assert.equal((await b.replace(id, version, exampleFiles())).version, version + 1);
});

test('failed writes and stale writers cannot alter evidence or append extra audit events', async t => {
  const storage = objects();
  const { clients: [a] } = await instance(t, storage);
  const { clients: [, b] } = await instance(t, storage);
  const initial = await a.create(exampleFiles());
  const { id, version, pending } = initial;
  const decide = client => client.decide(id, version, pending[0].id, { action: 'request', note: 'private note' });
  const write = storage.write;
  storage.write = async (key, ...args) => {
    if (key === path(id)) throw Error('Write unavailable');
    return write(key, ...args);
  };
  await assert.rejects(decide(a), { status: 500 });
  await assert.rejects(b.delete(id, version), { status: 500 });
  storage.write = write;
  assert.deepEqual(await b.get(id), initial);
  await assert.rejects(a.create(exampleFiles()), full);
  collide(storage, path(id));
  const race = await Promise.allSettled([decide(a), decide(b)]);
  assert.equal(race.filter(x => x.status === 'fulfilled').length, 1);
  assert.equal(race.find(x => x.status === 'rejected').reason.code, 'VERSION_CONFLICT');
  await assert.rejects(a.delete(id, version), stale);
  assert.equal((await b.get(id)).version, version + 1);
  assert.deepEqual(storage.values(cases)[0].audit.map(e => e.action), ['files', 'request']);
});

function assertReceipt(receipt, id) {
  assert.deepEqual(Object.keys(receipt).sort(), ['caseId', 'closed', 'events', 'purgeAt', 'tenantId']);
  assert.equal(receipt.purgeAt, receipt.closed + day);
  assert.match(receipt.tenantId, /^[a-f0-9]{64}$/);
  assert.match(receipt.caseId, /^[a-f0-9]{64}$/);
  for (const event of receipt.events) {
    assert.deepEqual(Object.keys(event).sort(), ['action', 'actorId', 'at', 'revision', 'version']);
    if (event.action === 'expired') assert.equal(event.actorId, null);
    else assert.match(event.actorId, /^[a-f0-9]{64}$/);
  }
  const raw = JSON.stringify(receipt);
  for (const secret of [id, 'Harbor Light', 'private note', ...exampleFiles().map(f => f.name),
    ...principals.flatMap(p => [p.token, p.actor, p.tenant])]) assert.ok(!raw.includes(secret));
}

test('deletion leaves only a redacted receipt, retries interrupted archival and purges on time', async t => {
  const storage = objects();
  const advance = clock(t);
  const { store, clients: [a] } = await instance(t, storage);
  const { store: other, clients: [, b] } = await instance(t, storage);
  let state = await a.create(exampleFiles());
  const { id } = state;
  state = await a.replace(id, state.version, exampleFiles());
  for (const finding of state.pending) {
    state = await a.decide(id, state.version, finding.id, { action: 'select', index: 0, note: 'private note' });
  }
  state = await b.approve(id, state.version);
  await b.delete(id, state.version);
  const receipt = storage.values(cases)[0];
  assertReceipt(receipt, id);
  assert.deepEqual(receipt.events.map(e => e.action), ['files', 'files', 'select', 'select', 'reviewed', 'deleted']);
  assert.deepEqual(receipt.events.map(e => e.revision), [1, 2, 2, 2, 2, 2]);
  assert.notEqual(receipt.events[0].actorId, receipt.events.at(-1).actorId);
  await assert.rejects(a.get(id), { status: 404 });
  const write = storage.write;
  storage.write = async () => { throw Error('Archive offline'); };
  await assert.rejects(store.cleanup(), { name: 'CleanupError', failed: 1, archived: 0 });
  storage.write = write;
  assert.deepEqual(storage.values(cases), [receipt]);
  const remove = storage.remove;
  storage.remove = async () => { throw Error('Interrupted removal'); };
  await assert.rejects(other.cleanup(), { name: 'CleanupError', failed: 1, archived: 0 });
  storage.remove = remove;
  assert.deepEqual(storage.values(archives), [receipt]);
  assert.equal(await store.cleanup(), 1);
  assert.deepEqual(storage.values(cases), []);
  advance(day - 1);
  await other.cleanup();
  assert.deepEqual(storage.values(archives), [receipt]);
  advance(1);
  await store.cleanup();
  assert.deepEqual(storage.values(archives), []);
});

test('expiry hides the case before cleanup, retains its receipt then purges it', async t => {
  const storage = objects();
  const advance = clock(t);
  const { store, clients: [client] } = await instance(t, storage, { ttlMs: 1000 });
  const { id } = await client.create(exampleFiles());
  const old = await store.read(id, principals[0].tenant);
  advance(1000);
  await assert.rejects(client.get(id), { status: 404 });
  assert.equal(await store.commit(id, old, null, principals[0].actor), false);
  assert.equal(await store.cleanup(), 1);
  assert.deepEqual(storage.values(cases), []);
  const receipt = storage.values(archives)[0];
  assertReceipt(receipt, id);
  assert.deepEqual(receipt.events.map(e => e.action), ['files', 'expired']);
  advance(day);
  await store.cleanup();
  assert.deepEqual(storage.values(archives), []);
});

// A keyset cursor continues after the last returned key even if it was deleted.
function pagedObjects() {
  const storage = objects();
  storage.listPage = async (prefix, cursor, limit) => {
    const paths = (await Array.fromAsync(storage.keys(prefix))).sort().filter(k => !cursor || k > cursor);
    const keys = paths.slice(0, limit);
    return { keys, cursor: paths.length > limit ? keys.at(-1) : undefined };
  };
  return storage;
}

async function seed(storage, id, expires = Date.now() - 1) {
  await storage.write(path(id), {
    tenant: principals[0].tenant, expires, documents: [], history: [{ action: 'files', revision: 1 }]
  });
}

test('cleanup isolates bad objects, advances both pages across cold starts and retries on wraparound', async () => {
  const storage = pagedObjects();
  const cleanup = () => createDurableStore(storage, { cleanupBatchSize: 2 }).cleanup();
  await storage.write(archives + '1-0.json', { purgeAt: 1 });
  await storage.write(archives + '1-1.json', { purgeAt: 1 });
  for (const id of ['a', 'b', 'c']) {
    await seed(storage, id);
    await storage.write(archives + '1-' + id + '.json', { purgeAt: 1 });
  }
  const read = storage.read;
  storage.read = async key => {
    if (key === path('a') || key === archives + '1-a.json') throw Error('sensitive record ' + principals[0].token);
    return read(key);
  };
  await assert.rejects(cleanup(), error => {
    assert.ok(error instanceof CleanupError);
    assert.equal(error.message, 'Submission cleanup incomplete.');
    assert.equal(error.failed, 2);
    assert.equal(error.archived, 1);
    assert.equal(error.cause, undefined);
    assert.ok(!JSON.stringify(error).includes(principals[0].token));
    return true;
  });
  assert.equal(await read(path('b')), undefined);
  assert.equal(await read(archives + '1-b.json'), undefined);
  assert.ok(await read(path('c')));
  assert.ok(await read(archives + '1-c.json'));
  assert.equal(await cleanup(), 1);
  assert.equal(await read(path('c')), undefined);
  assert.equal(await read(archives + '1-c.json'), undefined);
  storage.read = read;
  assert.equal(await cleanup(), 1);
  assert.deepEqual(storage.values(cases), []);
  assert.equal(await read(archives + '1-a.json'), undefined);
  assert.equal(storage.values(archives).length, 3);
});

test('the archive cursor wraps even as every sweep appends a full batch of receipts', async t => {
  const storage = pagedObjects();
  const advance = clock(t);
  const cleanup = () => createDurableStore(storage, { cleanupBatchSize: 1 }).cleanup();
  const retry = archives + '1-a.json';
  await storage.write(retry, { purgeAt: 1 });
  await storage.write(archives + '1-b.json', { purgeAt: 1 });
  const remove = storage.remove;
  storage.remove = async (key, etag) => {
    if (key === retry) throw Error('Temporary outage');
    return remove(key, etag);
  };
  await seed(storage, 'first');
  await assert.rejects(cleanup(), { name: 'CleanupError', failed: 1, archived: 1 });
  storage.remove = remove;
  for (const id of ['second', 'third']) {
    advance(1);
    await seed(storage, id);
    assert.equal(await cleanup(), 1);
  }
  assert.equal(await storage.read(retry), undefined);
  assert.equal(storage.values(archives).length, 3);
});

test('keys-only adapters scan past live sessions while bounding each call', async () => {
  const storage = objects();
  for (const cleanupBatchSize of [0, 1.1, 101, Infinity]) {
    assert.throws(() => createDurableStore(storage, { cleanupBatchSize }), /Invalid cleanup batch/);
  }
  const store = createDurableStore(storage, { cleanupBatchSize: 1 });
  await seed(storage, 'live', Date.now() + day);
  await seed(storage, 'old');
  assert.equal(await store.cleanup(), 0);
  assert.ok(await storage.read(path('old')));
  assert.equal(await store.cleanup(), 1);
  assert.ok(await storage.read(path('live')));
  assert.equal(await storage.read(path('old')), undefined);
});

test('an invalid session cursor resets without preventing audit purges', async () => {
  const storage = pagedObjects();
  const cleanup = () => createDurableStore(storage, { cleanupBatchSize: 1 }).cleanup();
  await seed(storage, 'a');
  await seed(storage, 'b');
  assert.equal(await cleanup(), 1);
  await storage.write(archives + '1-old.json', { purgeAt: 1 });
  const list = storage.listPage;
  storage.listPage = async (prefix, cursor, limit) => {
    if (prefix === cases && cursor) throw Error('Expired storage cursor');
    return list(prefix, cursor, limit);
  };
  await assert.rejects(cleanup(), { name: 'CleanupError', failed: 1, archived: 0 });
  assert.equal(await storage.read(archives + '1-old.json'), undefined);
  assert.equal(await cleanup(), 1);
});
