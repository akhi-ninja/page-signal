import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createSubmissionServer } from '@pagesignal/submission-api';
import { createSubmissionClient, SubmissionApiError } from '@pagesignal/submission-client';

const form = new File(['Application\nNamed insured: Café Example LLC\nEffective date: 2027-01-01\nBusiness description: Café'], 'app.txt');
const update = new File(['Supplement\nEffective date: 2027-02-01'], 'update.txt');
const schedule = new File(['Location ID,Address,TIV\nA,10 Harbor Way,4545.05'], 'sov.csv');
const apiError = (status, code) => error =>
  error instanceof SubmissionApiError && error.status === status && error.code === code;

async function serve(t) {
  const token = randomUUID(), observer = randomUUID();
  const server = createSubmissionServer({ principals: [
    { token, actor: 'Sam', tenant: 'demo' },
    { token: observer, actor: 'Kim', tenant: 'demo', readOnly: true }
  ] });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const baseUrl = new URL('http://127.0.0.1:' + server.address().port);
  return { baseUrl, token, observer, client: createSubmissionClient({ baseUrl, token }) };
}

test('client runs a complete remote review and blocks stale writes across revisions', async t => {
  const { client } = await serve(t);
  const [row] = await client.readSov(schedule);
  assert.equal(row.total, 454505);
  assert.equal(row.columns.total, 'C');
  const first = await client.create([form, update, schedule]);
  const { id, version } = first;
  assert.deepEqual(await client.get(id), first);
  assert.equal(first.result.fields.namedInsured.value, 'Café Example LLC');
  assert.equal(first.pending.length, 1);
  const finding = first.pending[0].id;
  await assert.rejects(client.approve(id, version), apiError(409, 'REVIEW_REQUIRED'));
  const asked = await client.decide(id, version, finding, { action: 'request', note: 'Confirm date' });
  assert.match(await client.requests(id), /Confirm date/);
  const choice = { action: 'select', index: 1, note: 'Confirmed supplement' };
  await assert.rejects(client.decide(id, version, finding, choice), apiError(409, 'VERSION_CONFLICT'));
  await assert.rejects(client.decide(id, asked.version, finding, { ...choice, index: 8 }), apiError(422, 'INVALID_DECISION'));
  const decided = await client.decide(id, asked.version, finding, choice);
  assert.equal(await client.requests(id), '');
  const signed = await client.approve(id, decided.version);
  const result = await client.exportReviewed(id);
  assert.equal(result.reviewed.reviewer, 'Sam');
  assert.equal(result.fields.effectiveDate.value, '2027-02-01');
  assert.equal(result.history[2].selected.document, 'update.txt');
  const reopened = await client.decide(id, signed.version, finding, { action: 'reopen', note: 'New evidence' });
  await assert.rejects(client.exportReviewed(id), apiError(409, 'REVIEW_REQUIRED'));
  const replaced = await client.replace(id, reopened.version, [form, schedule]);
  assert.equal(replaced.revision, 2);
  assert.equal(replaced.pending.length, 0);
  await assert.rejects(client.delete(id, reopened.version), apiError(409, 'VERSION_CONFLICT'));
  assert.equal(await client.delete(id, replaced.version), undefined);
  await assert.rejects(client.get(id), apiError(404, 'NOT_FOUND'));
});

test('client refreshes credentials per call and propagates cancellation and server errors', async t => {
  const { baseUrl, token, observer } = await serve(t);
  let credential = token;
  const client = createSubmissionClient({ baseUrl: baseUrl.href, token: async () => credential });
  const { id, version } = await client.create([form, schedule]);
  await assert.rejects(client.get(id, AbortSignal.abort()), { name: 'AbortError' });
  await assert.rejects(client.readSov(new File(['Address,TIV\nA,-1'], 'invalid.csv')), apiError(422, 'INVALID_DOCUMENT'));
  credential = observer;
  assert.equal((await client.get(id)).version, version);
  await assert.rejects(client.delete(id, version), apiError(403, 'READ_ONLY'));
  credential = randomUUID();
  await assert.rejects(client.get(id), apiError(401, 'UNAUTHORIZED'));
  credential = '';
  await assert.rejects(client.get(id), /credential/);
});

test('client rejects invalid service URLs, IDs, and unsupported upload sizes before transport', async () => {
  for (const baseUrl of ['http://example.test', 'https://user@example.test', 'https://example.test/?q=1', 'https://example.test/#hash']) {
    assert.throws(() => createSubmissionClient({ baseUrl, token: 'unused' }), TypeError);
  }
  const client = createSubmissionClient({
    baseUrl: 'https://example.test', token: 'unused', fetch() { assert.fail('Unexpected network request'); }
  });
  assert.throws(() => client.get('../sov'), TypeError);
  await assert.rejects(client.create([]), RangeError);
  await assert.rejects(client.create(Array(11).fill(form)), RangeError);
  await assert.rejects(client.readSov(new File([], 'empty.csv')), RangeError);
  const max = new File([new Uint8Array(5 * 1024 * 1024)], 'large.csv');
  await assert.rejects(client.create([max, max, max]), RangeError);
});
