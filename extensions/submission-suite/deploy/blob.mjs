import { put, get, head, del, list, BlobPreconditionFailedError, BlobNotFoundError } from '@vercel/blob';
import { restore } from './session.mjs';

const prefix = 'submission-v1/';
const key = id => prefix + id + '.json';
const options = { access: 'private', addRandomSuffix: false, contentType: 'application/json', cacheControlMaxAge: 60 };
function encode(tenant, expires, { documents, history }) {
  return JSON.stringify({ tenant, expires, documents, history });
}

async function readRecord(path) {
  // Get the storage ETag before reading the body. If the record changes
  // between these calls the conditional write fails instead of losing an edit.
  try {
    const { etag } = await head(path);
    const result = await get(path, { access: 'private', useCache: false });
    if (!result) return null;
    if (!etag) throw Error('Missing storage version.');
    return { record: await new Response(result.stream).json(), etag };
  } catch (error) {
    if (error instanceof BlobNotFoundError) return null;
    throw error;
  }
}

function conflict(error) {
  return error instanceof BlobPreconditionFailedError || error instanceof BlobNotFoundError;
}

export const store = {
  async create(id, tenant, expires, view, limit) {
    if ((await list({ prefix, limit })).blobs.length >= limit) {
      await cleanup();
      if ((await list({ prefix, limit })).blobs.length >= limit) return false;
    }
    await put(key(id), encode(tenant, expires, view), options);
    return true;
  },
  async read(id, tenant) {
    const stored = await readRecord(key(id));
    if (!stored || stored.record.tenant !== tenant || stored.record.expires <= Date.now()) return;
    return {
      session: restore(stored.record), tenant, expires: stored.record.expires, etag: stored.etag
    };
  },
  async commit(id, { tenant, expires, etag }, next) {
    if (!etag || expires <= Date.now()) return false;
    try {
      if (!next) await del(key(id), { ifMatch: etag });
      else await put(key(id), encode(tenant, expires, next), { ...options, allowOverwrite: true, ifMatch: etag });
      return true;
    } catch (error) {
      if (conflict(error)) return false;
      throw error;
    }
  }
};

export async function cleanup() {
  let deleted = 0;
  const { blobs } = await list({ prefix, limit: 100 });
  for (const { pathname } of blobs) {
    const record = await readRecord(pathname);
    if (!record || record.record.expires > Date.now()) continue;
    try {
      await del(pathname, { ifMatch: record.etag });
      deleted++;
    } catch (error) {
      if (!conflict(error)) throw error;
    }
  }
  return deleted;
}
