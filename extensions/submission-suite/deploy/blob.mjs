import { put, get, head, del, list, BlobPreconditionFailedError, BlobNotFoundError } from '@vercel/blob';
import { createDurableStore } from './service/durable.mjs';

const options = { access: 'private', addRandomSuffix: false, contentType: 'application/json', cacheControlMaxAge: 60 };

const storage = {
  async read(path) {
    try {
      // Snapshot the storage version before reading. A compressed download
      // may carry a different HTTP entity tag from the stored object.
      const { etag } = await head(path);
      const result = await get(path, { access: 'private', useCache: false });
      if (!result) return;
      if (!etag) throw Error('Missing storage version.');
      return { value: await new Response(result.stream).json(), etag };
    } catch (error) {
      if (!(error instanceof BlobNotFoundError)) throw error;
    }
  },
  async write(path, value, etag) {
    try {
      await put(path, JSON.stringify(value), {
        ...options,
        ...(etag ? { allowOverwrite: true, ifMatch: etag } : {}),
        // Idle quota ledgers expire after even the longest possible lease.
        ...(path.startsWith('submission-quota-v1/') ? { ttlDays: 2 } : {}),
        ...(path.startsWith('submission-audit-v1/') ? {
          ttlDays: Math.max(1, Math.ceil((value.purgeAt - Date.now()) / 86_400_000))
        } : {})
      });
      return true;
    } catch (error) {
      if (etag && (error instanceof BlobPreconditionFailedError || error instanceof BlobNotFoundError)) return false;
      if (!etag) {
        const prior = await this.read(path);
        // A PUT may have succeeded before we lost the acknowledgement. Only
        // a unique case can safely recover this way. Keep ambiguous leases.
        if (path.startsWith('submission-v1/')) {
          if (prior && JSON.stringify(prior.value) === JSON.stringify(value)) return true;
        } else if (prior) return false;
      }
      throw error;
    }
  },
  async remove(path, etag) {
    if (!etag) throw Error('Missing storage version.');
    try {
      await del(path, { ifMatch: etag });
    } catch (error) {
      if (!(error instanceof BlobNotFoundError || error instanceof BlobPreconditionFailedError)) throw error;
    }
  },
  async listPage(prefix, cursor, limit) {
    const page = await list({ prefix, cursor, limit });
    return { keys: page.blobs.map(item => item.pathname), cursor: page.hasMore ? page.cursor : undefined };
  },
  async *keys(prefix) {
    let cursor;
    do {
      const page = await this.listPage(prefix, cursor, 100);
      yield* page.keys;
      cursor = page.cursor;
    } while (cursor);
  }
};

export const store = createDurableStore(storage, { auditDays: Number(process.env.PAGESIGNAL_AUDIT_DAYS ?? 30) });
export const cleanup = () => store.cleanup();
