import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { ReviewSession } from '@pagesignal/review';
import { readSov } from '@pagesignal/sov/node';
import { importDocuments } from '@pagesignal/submission/node';
import { createHostedHandler, createSubmissionServer } from '@pagesignal/submission-api';
import { createDurableStore } from '@pagesignal/submission-api/durable';
import { createSubmissionClient } from '@pagesignal/submission-client';

const limit = 4 * 1024 * 1024;
const tooLarge = { status: 413, code: 'TOO_LARGE' };
const actor = 'Checker';
const bytes = value => Buffer.byteLength(JSON.stringify(value));

async function instance(t, hosted) {
  const token = randomUUID();
  const options = { principals: [{ tenant: 'demo', token, actor }], maxSessions: 1 };
  const records = new Map();
  let writes = 0;
  const store = createDurableStore({
    async read(key) { return structuredClone(records.get(key)); },
    async write(key, value, etag) {
      if (records.get(key)?.etag !== etag) return false;
      if (key.startsWith('submission-v1/')) writes++;
      records.set(key, { value: structuredClone(value), etag: randomUUID() });
      return true;
    }
  });
  const server = hosted ? createServer(createHostedHandler(options, store)) : createSubmissionServer(options);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const baseUrl = 'http://127.0.0.1:' + server.address().port;
  return { client: createSubmissionClient({ baseUrl, token }), writes: () => writes };
}

// Spread an exact number of UTF-8 bytes across real, multibyte CSV addresses.
function schedule(padding, count = 250) {
  const rows = Array.from({ length: count }, (_, i) => {
    const n = Math.floor((padding + i) / count);
    return i + ',' + i + ' Main St' + 'É'.repeat(Math.floor(n / 2)) + 'x'.repeat(n % 2) + ',100';
  });
  return new File(['Location ID,Address,TIV\n', rows.join('\n')], 'values.csv');
}

function packet(padding, conflict = false) {
  const form = 'Application\nNamed insured: Sample LLC\nEffective date: 2027-01-01\nBusiness description: Bakery';
  return [new File([form, conflict ? '\nEffective date: 2028-01-01' : ''], 'form.txt'), schedule(padding)];
}

// Derive the expansion factor from the SDK so changes to evidence metadata
// don't silently turn a boundary case into an unrelated parser rejection.
async function paddingFor(target, measure) {
  const base = await measure(0);
  return Math.floor((target - base) / (await measure(1) - base));
}

test('SOV response includes the rows wrapper in the byte limit', async t => {
  const { client } = await instance(t, false);
  const rows = async file => readSov(new Uint8Array(await file.arrayBuffer()), file.name);
  const pad = await paddingFor(limit, async n => bytes(await rows(schedule(n, 550))));
  const file = schedule(pad, 550);
  const parsed = await rows(file);
  assert.ok(bytes(parsed) <= limit && bytes({ rows: parsed }) > limit);
  await assert.rejects(client.readSov(file), tooLarge);
});

for (const hosted of [false, true]) {
  const mode = hosted ? 'hosted' : 'local';
  test(mode + ' oversized snapshots release capacity and preserve a signed review', async t => {
    const { client, writes } = await instance(t, hosted);
    const large = packet(900_000);
    const docs = await importDocuments(large);
    const view = new ReviewSession(docs).snapshot();
    assert.ok(bytes(docs) < limit && JSON.stringify(view).length < limit && bytes(view) > limit);
    await assert.rejects(client.create(large), tooLarge);
    assert.equal(writes(), 0);
    const { id, version } = await client.create(packet(0));
    const approved = await client.approve(id, version);
    const exported = await client.exportReviewed(id);
    const before = writes();
    await assert.rejects(client.replace(id, approved.version, large), tooLarge);
    assert.equal(writes(), before);
    assert.deepEqual(await client.get(id), approved);
    assert.deepEqual(await client.exportReviewed(id), exported);
    assert.equal((await client.replace(id, approved.version, packet(1))).version, approved.version + 1);
  });

  test(mode + ' oversize decision leaves its version available for a shorter note', async t => {
    const { client, writes } = await instance(t, hosted);
    const pad = await paddingFor(limit - 1500, async n => {
      const review = new ReviewSession(await importDocuments(packet(n, true)));
      return bytes({ id: randomUUID(), ...review.snapshot() });
    });
    const initial = await client.create(packet(pad, true));
    const { id, version, pending } = initial;
    const request = note => client.decide(id, version, pending[0].id, { action: 'request', note });
    const before = writes();
    await assert.rejects(request('郡'.repeat(500)), tooLarge);
    assert.equal(writes(), before);
    assert.deepEqual(await client.get(id), initial);
    assert.equal((await request('Check')).version, version + 1);
  });

  test(mode + ' approval requires both the signed snapshot and the export to fit', async t => {
    const { client, writes } = await instance(t, hosted);
    const pad = await paddingFor(limit, async n => {
      const review = new ReviewSession(await importDocuments(packet(n)));
      return bytes({ id: randomUUID(), ...review.approve(actor, 1) });
    });
    const files = packet(pad);
    const review = new ReviewSession(await importDocuments(files));
    assert.ok(bytes({ id: randomUUID(), ...review.approve(actor, 1) }) <= limit);
    assert.ok(bytes(review.exportReviewed()) > limit);
    const initial = await client.create(files);
    const before = writes();
    await assert.rejects(client.approve(initial.id, initial.version), tooLarge);
    assert.equal(writes(), before);
    assert.deepEqual(await client.get(initial.id), initial);
    await assert.rejects(client.exportReviewed(initial.id), { status: 409, code: 'REVIEW_REQUIRED' });
  });
}
