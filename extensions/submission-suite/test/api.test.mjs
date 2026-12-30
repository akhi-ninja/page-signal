import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import { createSubmissionServer } from '@pagesignal/submission-api';
import contract from '@pagesignal/submission-api/openapi.json' with { type: 'json' };

const writer = { token: randomUUID(), tenant: 'one', actor: 'Sam' };
const reader = { token: randomUUID(), tenant: 'one', actor: 'Jamie', readOnly: true };
const other = { token: randomUUID(), tenant: 'two', actor: 'Sam' };
const file = (name, value) => ({ name, base64: Buffer.from(value).toString('base64') });
const application = file('application.txt', 'Application\nNamed insured: Sample LLC\nEffective date: 2027-01-01\nBusiness description: Bakery');
const values = file('values.csv', 'Location ID,Address,TIV\nA,1 North St,150.30');
const files = [application, values];
const conflict = [...files, file('change.txt', 'Supplement\nProposed effective date: 2027-02-01')];
const endpoint = '/v1/submissions';

async function service(t, options = {}) {
  const server = createSubmissionServer({ principals: [writer, reader, other], ...options });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;
  return async function request(path, status = 200, method = 'GET', body, principal = writer, type = 'application/json') {
    const headers = { 'content-type': type };
    if (principal) headers.authorization = 'Bearer ' + principal.token;
    const response = await fetch(base + path, {
      method, headers, body: typeof body === 'string' ? body : JSON.stringify(body)
    });
    const payload = response.status === 204 ? null : await response.json();
    const expected = Array.isArray(status) ? status : [status];
    assert.ok(expected.includes(response.status), path + ' returned ' + response.status + ' ' + JSON.stringify(payload)?.slice(0, 160));
    assert.equal(response.headers.get('cache-control'), 'no-store');
    if (response.status >= 400) {
      assert.ok(payload.error.code);
      assert.ok(payload.error.message);
    }
    return payload;
  };
}

test('startup denies missing or duplicate credentials and invalid bounds', () => {
  assert.throws(() => createSubmissionServer());
  for (const principals of [[], [writer, writer], [{ ...writer, token: 'short' }],
    [{ ...writer, tenant: '' }], [{ ...writer, actor: '' }], [{ ...writer, readOnly: 1 }]]) {
    assert.throws(() => createSubmissionServer({ principals }));
  }
  assert.throws(() => createSubmissionServer({ principals: [writer], ttlMs: 0 }));
  assert.throws(() => createSubmissionServer({ principals: [writer], maxSessions: -1 }));
});

test('public metadata, protected routes, isolated tenants and read-only access', async t => {
  const request = await service(t);
  assert.deepEqual(await request('/health', 200, 'GET', undefined, null), { ok: true });
  const spec = await request('/openapi.json', 200, 'GET', undefined, null);
  assert.deepEqual(spec, contract);
  assert.equal(Object.keys(spec.paths).length, 9);
  for (const [, path] of JSON.stringify(spec).matchAll(/"\$ref":"#\/([^"]+)"/g)) {
    assert.ok(path.split('/').reduce((o, k) => o?.[k], spec), path);
  }
  await request(endpoint, 401, 'POST', { files }, null);
  await request(endpoint, 401, 'POST', { files }, { token: randomUUID() });
  await request(endpoint, 403, 'POST', { files }, reader);
  await request(endpoint, 400, 'POST', { files, tenant: other.tenant });
  const session = await request(endpoint, 201, 'POST', { files });
  const path = endpoint + '/' + session.id;
  assert.deepEqual(await request(path, 200, 'GET', undefined, reader), session);
  await request(path, 404, 'GET', undefined, other);
  await request(path + '/approve', 403, 'POST', { version: 1 }, reader);
  await request(path + '/approve', 400, 'POST', { version: 1, reviewer: 'Jane' });
  await request(path + '/export', 409, 'GET', undefined, reader);
  const reviewed = await request(path + '/approve', 200, 'POST', { version: 1 });
  assert.equal(reviewed.signoff.reviewer, writer.actor);
  const duplicate = await request(path + '/approve', 409, 'POST', { version: reviewed.version });
  assert.equal(duplicate.error.code, 'ALREADY_REVIEWED');
  assert.equal((await request(path + '/export', 200, 'GET', undefined, reader)).total, 15030);
  await request(path + '/export', 404, 'GET', undefined, other);
  await request(path + '?version=2', 404, 'DELETE', undefined, other);
  await request(path + '?version=2', 403, 'DELETE', undefined, reader);
});

test('SOV import and complete review with correction, evidence, approval, invalidation and deletion', async t => {
  const request = await service(t);
  const { rows } = await request('/v1/sov', 200, 'POST', values);
  assert.equal(rows[0].total, 15030);
  assert.equal(rows[0].columns.total, 'C');
  const s = await request(endpoint, 201, 'POST', { files: conflict });
  assert.equal(s.version, 1);
  assert.equal(s.result.total, 15030);
  assert.equal(s.pending.length, 1);
  const id = s.pending[0].id;
  const path = endpoint + '/' + s.id;
  await request(path + '/approve', 409, 'POST', { version: 1 });
  await request(path + '/export', 409);
  const ask = { version: 1, id, action: 'request', note: 'Check effective date' };
  await request(path + '/decisions', 400, 'POST', { ...ask, reviewer: 'Someone else' });
  const pending = await request(path + '/decisions', 200, 'POST', ask);
  assert.equal(pending.pending[0].status, 'requested');
  assert.match((await request(path + '/requests')).text, /Check effective date/);
  assert.equal((await request(path + '/decisions', 409, 'POST', ask)).error.code, 'VERSION_CONFLICT');
  const select = { version: 2, id, action: 'select', note: 'Confirmed change', index: 1 };
  await request(path + '/decisions', 422, 'POST', { ...select, index: 8 });
  const selected = await request(path + '/decisions', 200, 'POST', select);
  assert.equal(selected.pending.length, 0);
  assert.equal((await request(path + '/requests')).text, '');
  await request(path + '/export', 409);
  await request(path + '/approve', 200, 'POST', { version: 3 });
  const exported = await request(path + '/export');
  assert.equal(exported.fields.effectiveDate.value, '2027-02-01');
  assert.equal(exported.history[2].selected.page, 1);
  assert.equal(exported.history[2].reviewer, writer.actor);
  assert.equal(exported.reviewed.reviewer, writer.actor);
  await request(path + '/decisions', 200, 'POST', { ...ask, action: 'reopen', version: 4 });
  await request(path + '/export', 409);
  await request(path, 409, 'PUT', { version: 4, files });
  const changed = await request(path, 200, 'PUT', { version: 5, files });
  assert.equal(changed.version, 6);
  assert.equal(changed.revision, 2);
  assert.equal(changed.signoff, null);
  await request(path + '/export', 409);
  await request(path, 400, 'DELETE');
  await request(path + '?version=2', 409, 'DELETE');
  await request(path + '?version=6', 204, 'DELETE');
  await request(path, 404);
});

test('malformed or oversized bodies and failed replacements leave the original review intact', async t => {
  const request = await service(t);
  await request(endpoint, 415, 'POST', 'not json', writer, 'text/plain');
  await request(endpoint, 400, 'POST', '{malformed');
  for (const input of [null, [], { files: [] }, { files: Array(11).fill(values) },
    { files: [{ name: 'a.csv', base64: 'bad!' }] }, { files: [file('../a.txt', 'data')] }]) {
    await request(endpoint, 400, 'POST', input);
  }
  await request('/v1/sov', 400, 'POST', application);
  const invalid = file('private-customer.csv', 'Address,TIV\nExample St,999.999');
  const response = await request('/v1/sov', 422, 'POST', invalid);
  assert.doesNotMatch(JSON.stringify(response), /private-customer|Example St|999\.999/);
  const s = await request(endpoint, 201, 'POST', { files });
  const path = endpoint + '/' + s.id;
  await request(path + '/approve', 413, 'POST', { version: 1, extra: 'a'.repeat(32768) });
  await request(path, 422, 'PUT', { version: 1, files: [application, invalid] });
  assert.deepEqual(await request(path), s);
});

test('concurrent updates from the same version admit only one writer', async t => {
  const request = await service(t);
  const { id } = await request(endpoint, 201, 'POST', { files });
  const path = endpoint + '/' + id;
  const results = await Promise.all([1, 2].map(() => request(path, [200, 409], 'PUT', { files, version: 1 })));
  assert.equal(results.filter(x => x.version === 2).length, 1);
  assert.equal(results.filter(x => x.error?.code === 'VERSION_CONFLICT').length, 1);
  assert.equal((await request(path)).version, 2);
});

test('session cap, expiration and slot reuse', async t => {
  const request = await service(t, { ttlMs: 350, maxSessions: 1 });
  const { id } = await request(endpoint, 201, 'POST', { files });
  await request(endpoint, 503, 'POST', { files });
  await sleep(420);
  await request(endpoint + '/' + id, 404);
  await request(endpoint, 201, 'POST', { files });
});
