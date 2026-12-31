import { opaqueId, tenantLimits } from './limits.mjs';
import { restoreAsync } from './session.mjs';

const sessions = 'submission-v1/';
const archives = 'submission-audit-v1/';
const key = id => sessions + id + '.json';

function event(tenant, actor, action, version, revision) {
  return {
    at: new Date().toISOString(), action, version, revision,
    actorId: actor ? opaqueId(tenant, actor) : null
  };
}

// Persist a minimal audit entry and the mutation in the SAME conditional
// write. No document content, names, reviewer notes or credentials in audit.
function encode(tenant, expires, { documents, history, version, revision }, actor, prior = []) {
  const action = history.at(-1).action;
  return { tenant, expires, documents, history,
    audit: [...prior, event(tenant, actor, action, version, revision)] };
}

export class CleanupError extends Error {
  constructor(failed, archived) {
    super('Submission cleanup incomplete.');
    this.name = 'CleanupError';
    this.failed = failed;
    this.archived = archived;
  }
}

// Each namespace gets its own budget. A bad object is retried on the next
// pass through that namespace instead of permanently blocking later pages.
function batchReader(storage, batchSize) {
  const iterators = new Map();
  return async function visit(prefix, process) {
    // The archive scan must outpace the newest receipts even when every
    // session in a full batch expires, or its cursor may never wrap.
    const limit = prefix === archives ? batchSize * 2 : batchSize;
    if (!storage.listPage) {
      // Older adapters can resume an iterator while this store is alive.
      let iterator = iterators.get(prefix);
      const paths = [];
      if (iterator) {
        iterators.delete(prefix);
        const next = await iterator.next();
        if (next.done) iterator = undefined;
        else paths.push(next.value);
      }
      iterator ??= storage.keys(prefix)[Symbol.asyncIterator]();
      try {
        while (paths.length < limit) {
          const next = await iterator.next();
          if (next.done) break;
          paths.push(next.value);
        }
      } finally {
        if (paths.length === limit) iterators.set(prefix, iterator);
        await process(paths);
      }
      return;
    }

    // Persist opaque cursors across cold starts. Save only after processing,
    // using the version we read so overlapping jobs cannot undo newer progress.
    const checkpoint = 'submission-maintenance-v1/' + prefix + 'cursor.json';
    const prior = await storage.read(checkpoint);
    const cursor = prior?.value?.cursor;
    let page;
    try {
      page = await storage.listPage(prefix, cursor, limit);
      if (!Array.isArray(page.keys) || page.keys.length > limit ||
          (page.cursor != null && (typeof page.cursor !== 'string' || !page.cursor || page.cursor === cursor))) {
        throw Error('Invalid storage page.');
      }
    } catch (error) {
      // Stale pagination tokens must not strand a namespace indefinitely.
      if (prior) await storage.remove(checkpoint, prior.etag);
      throw error;
    }
    await process(page.keys);
    if (page.cursor) await storage.write(checkpoint, { cursor: page.cursor }, prior?.etag);
    else if (prior) await storage.remove(checkpoint, prior.etag);
  };
}

export function createDurableStore(storage, { auditDays = 30, cleanupBatchSize = 32 } = {}) {
  if (!Number.isInteger(auditDays) || auditDays < 1 || auditDays > 365) throw Error('Invalid audit retention.');
  if (!Number.isInteger(cleanupBatchSize) || cleanupBatchSize < 1 || cleanupBatchSize > 100) {
    throw Error('Invalid cleanup batch size.');
  }
  const visit = batchReader(storage, cleanupBatchSize);
  const limits = tenantLimits(storage);

  // First replace the live case with a content-free receipt. A crash during
  // archival leaves a retryable receipt and never reopens a deleted case.
  async function retire(path, entry, actor, action) {
    const { tenant, history, audit = [] } = entry.value;
    const closed = Date.now();
    const receipt = {
      closed, purgeAt: closed + auditDays * 86_400_000,
      tenantId: opaqueId(tenant),
      caseId: opaqueId(tenant, path),
      events: [...audit, event(tenant, actor, action, history.length, history.at(-1).revision)]
    };
    return storage.write(path, receipt, entry.etag);
  }

  async function archive(path, { value, etag }) {
    if (value.purgeAt > Date.now()) {
      const dest = archives + value.purgeAt + '-' + value.caseId + '.json';
      if (!await storage.write(dest, value)) {
        const prior = await storage.read(dest);
        if (!prior || JSON.stringify(prior.value) !== JSON.stringify(value)) throw Error('Audit archive conflict.');
      }
    }
    await storage.remove(path, etag);
  }

  return {
    limits,
    async create(id, tenant, expires, view, _limit, actor) {
      return storage.write(key(id), encode(tenant, expires, view, actor));
    },
    async read(id, tenant) {
      const item = await storage.read(key(id));
      if (!item || item.value.closed || item.value.tenant !== tenant || item.value.expires <= Date.now()) return;
      return { ...item, tenant, expires: item.value.expires, session: await restoreAsync(item.value) };
    },
    async commit(id, entry, next, actor) {
      if (!entry.etag || entry.expires <= Date.now()) return false;
      if (!next) return retire(key(id), entry, actor, 'deleted');
      const record = encode(entry.tenant, entry.expires, next, actor, entry.value.audit);
      return storage.write(key(id), record, entry.etag);
    },
    async cleanup() {
      let archived = 0;
      let failed = 0;
      async function sweep(prefix, handle) {
        try {
          await visit(prefix, async paths => {
            for (let i = 0; i < paths.length; i += 4) {
              await Promise.all(paths.slice(i, i + 4).map(async path => {
                try {
                  if (!path.startsWith(prefix)) throw Error('Unexpected storage key.');
                  await handle(path);
                } catch {
                  failed++;
                }
              }));
            }
          });
        } catch {
          failed++;
        }
      }

      await sweep(sessions, async path => {
        let item = await storage.read(path);
        if (!item) return;
        if (!item.value.closed) {
          if (item.value.expires > Date.now() || !await retire(path, item, null, 'expired')) return;
          item = await storage.read(path);
        }
        if (item?.value.closed) {
          await archive(path, item);
          archived++;
        }
      });
      await sweep(archives, async path => {
        const purgeAt = Number(path.slice(archives.length).split('-')[0]);
        if (purgeAt <= Date.now()) {
          const item = await storage.read(path);
          if (item && item.value.purgeAt <= Date.now()) await storage.remove(path, item.etag);
        }
      });
      if (failed) throw new CleanupError(failed, archived);
      return archived;
    }
  };
}
