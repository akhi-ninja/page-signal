export class SubmissionApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'SubmissionApiError';
    this.status = status;
    this.code = code;
  }
}

async function encode(file) {
  if (!file?.size || file.size > 5 * 1024 * 1024) throw new RangeError('Provide a nonempty file up to 5 MiB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length !== file.size) throw new RangeError('File size changed.');
  if (bytes.toBase64) return { name: file.name, base64: bytes.toBase64() };
  const parts = [];
  for (let i = 0; i < bytes.length; i += 16384) parts.push(String.fromCharCode(...bytes.subarray(i, i + 16384)));
  return { name: file.name, base64: btoa(parts.join('')) };
}

async function packet(files) {
  if (!Array.isArray(files) || !files.length || files.length > 10) throw new RangeError('Supply 1–10 files.');
  if (files.reduce((n, f) => n + Math.ceil(f.size / 3) * 4, 0) > 16 * 1024 * 1024) {
    throw new RangeError('Encoded submission exceeds 16 MiB.');
  }
  return Promise.all(files.map(encode));
}

function route(id) {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new TypeError('Invalid submission ID.');
  return 'submissions/' + id;
}

export function createSubmissionClient({ baseUrl, token, fetch: send = globalThis.fetch }) {
  const base = new URL(baseUrl);
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname);
  if ((base.protocol !== 'https:' && !(base.protocol === 'http:' && loopback)) ||
      base.username || base.password || base.search || base.hash) {
    throw new TypeError('Use an HTTPS service URL or a loopback HTTP URL without credentials, query or fragment.');
  }
  const prefix = base.href.replace(/\/?$/, '/') + 'v1/';
  async function request(method, path, data, signal) {
    const credential = typeof token === 'function' ? await token() : token;
    if (typeof credential !== 'string' || !credential.trim()) throw new Error('Missing submission API credential.');
    const headers = { authorization: 'Bearer ' + credential, accept: 'application/json' };
    if (data) headers['content-type'] = 'application/json';
    const response = await send(prefix + path, {
      method, headers, body: data ? JSON.stringify(data) : undefined, signal, credentials: 'omit', redirect: 'error'
    });
    if (response.status === 204) return;
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload) {
      throw new SubmissionApiError(response.status, payload?.error?.code ?? 'INVALID_RESPONSE',
        payload?.error?.message ?? 'Unexpected submission API response.');
    }
    return payload;
  }

  return {
    async readSov(file, signal) { return (await request('POST', 'sov', await encode(file), signal)).rows; },
    async create(files, signal) { return request('POST', 'submissions', { files: await packet(files) }, signal); },
    get(id, signal) { return request('GET', route(id), null, signal); },
    async replace(id, version, files, signal) {
      return request('PUT', route(id), { version, files: await packet(files) }, signal);
    },
    decide(id, version, findingId, { action, note, index }, signal) {
      return request('POST', route(id) + '/decisions', { version, id: findingId, action, index, note }, signal);
    },
    async requests(id, signal) { return (await request('GET', route(id) + '/requests', null, signal)).text; },
    approve(id, version, signal) { return request('POST', route(id) + '/approve', { version }, signal); },
    exportReviewed(id, signal) { return request('GET', route(id) + '/export', null, signal); },
    delete(id, version, signal) {
      return request('DELETE', route(id) + '?version=' + encodeURIComponent(version), null, signal);
    }
  };
}
