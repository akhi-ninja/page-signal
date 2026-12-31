// Run in a clean npm project with Node 24.14+. Only local, fictional data is used.
import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { MemorySaver } from '@langchain/langgraph';
import { SyncDatabase, httpTransport } from '@pagesignal/sync';
import { createPageWorkflow, workflowConfig } from '@pagesignal/orchestrator';
import { createClaimDraft } from '@pagesignal/healthcare/claims';
import { toClaimResource } from '@pagesignal/healthcare/fhir';
import { createSubmissionServer } from '@pagesignal/submission-api';
import { createSubmissionClient } from '@pagesignal/submission-client';

const expected = {
  sync: '0.1.3',
  orchestrator: '0.1.2',
  healthcare: '0.1.1',
  'submission-api': '2.1.0-preview.2'
};
for (const [name, version] of Object.entries(expected)) {
  const path = new URL('./node_modules/@pagesignal/' + name + '/package.json', import.meta.url);
  const info = JSON.parse(await readFile(path, 'utf8'));
  assert.equal(info.name, '@pagesignal/' + name);
  assert.equal(info.version, version, info.name);
}

async function local(server, run) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    await run('http://127.0.0.1:' + server.address().port);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

async function sync() {
  if (!navigator.locks) Object.defineProperty(navigator, 'locks', {
    value: { request: (_name, _opts, run) => run() }
  });
  const sent = [];
  const server = createServer(async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    if (req.url.startsWith('/pull?')) return res.end(JSON.stringify({ cursor: '0', changes: [] }));
    let data = '';
    for await (const chunk of req) data += chunk;
    const edit = JSON.parse(data);
    sent.push(edit.id);
    if (edit.id === 'refused') return res.writeHead(413).end('{}');
    res.end('{"ok":true}');
  });
  await local(server, async baseUrl => {
    const name = randomUUID();
    const draft = { text: '界'.repeat(22000) };
    const offline = new SyncDatabase(name);
    try { await offline.collection('notes').put('large', draft); }
    finally { offline.close(); }
    const db = new SyncDatabase(name);
    try {
      const notes = db.collection('notes');
      const transport = httpTransport(baseUrl, () => 'fictional');
      await notes.put('refused', { text: 'retain' });
      await notes.put('other', { text: 'still syncs' });
      assert.equal(await db.sync(transport), undefined);
      assert.deepEqual(sent, ['refused', 'other']);
      const { conflicts } = await notes.list();
      assert.equal(conflicts.length, 2);
      assert.ok(conflicts.every(c => c.reason === 'mutation_too_large'));
      assert.deepEqual(conflicts.find(c => c.id === 'large').local.value, draft);
      await notes.resolve('large', { text: 'short' });
      await notes.resolve('refused');
      await db.sync(transport);
      assert.deepEqual(sent, ['refused', 'other', 'large']);
      assert.deepEqual((await notes.list()).conflicts, []);
    } finally { db.close(); }
  });
}

async function orchestrator() {
  const config = workflowConfig({ tenantId: 'demo', documentId: randomUUID() });
  const result = { document_type: 'invoice', classification_status: 'identified', fields: [], tables: [], review_notes: [] };
  let calls = 0;
  const options = {
    page: { image: 'data:image/jpeg;base64,YQ==', text: '' },
    checkpointer: new MemorySaver(), requireApproval: true,
    extractPage: async () => { calls++; return result; }
  };
  const workflow = createPageWorkflow(options);
  assert.equal((await workflow.start(config)).__interrupt__.length, 1);
  for (const edit of [{ fields: [{ label: 'incomplete' }] }, { review_notes: [{}] }]) {
    await assert.rejects(workflow.resume({ approved: true, result: { ...result, ...edit } }, config), /Correct invalid fields/);
  }
  const valid = { ...result, review_notes: ['Checked'] };
  const final = await createPageWorkflow(options).resume({ approved: true, result: valid }, config);
  assert.equal(final.status, 'completed');
  assert.deepEqual(final.result, valid);
  assert.equal(calls, 1);
}

function healthcare() {
  const line = { id: 'L1', serviceDate: '2024-02-29', codeSystem: 'urn:test', code: 'A', amountMinor: 123 };
  const claim = createClaimDraft({
    id: 'C', patientId: 'P', payerId: 'Y', providerId: 'V', currency: 'USD',
    lines: [line, { ...line, id: 'L2' }]
  });
  const options = {
    claimType: { system: 'urn:test', code: 'professional' },
    priority: { system: 'urn:test', code: 'normal' }, minorUnitDigits: 2
  };
  assert.equal(toClaimResource(claim, options).item[0].servicedDate, '2024-02-29');
  for (const date of ['2026-02-29', '2026-02-30', '2026-01-01T00:00:00Z']) {
    claim.lines[1].serviceDate = date;
    assert.throws(() => toClaimResource(claim, options), /Invalid service date/);
  }
}

async function api() {
  const token = randomUUID();
  const server = createSubmissionServer({ principals: [{ tenant: 'demo', actor: 'Demo reviewer', token }] });
  const form = new File(['Application\nNamed insured: Sample LLC\nEffective date: 2027-01-01\nBusiness description: Bakery'], 'form.txt');
  const schedule = new File(['Location ID,Address,TIV\nA,1 Example St,150.30'], 'schedule.csv');
  const over = new File(['Location ID,Address,Building,Contents,Business Income,TIV\n',
    ...Array.from({ length: 255 }, (_, i) => (i+1) + ',' + (i+1) + ' Example St,100,10,10,130\n')], 'many.csv');
  const workers = [];
  const track = worker => workers.push(worker);
  await local(server, async baseUrl => {
    const client = createSubmissionClient({ baseUrl, token });
    process.on('worker', track);
    try {
      assert.equal((await client.readSov(schedule))[0].total, 15030);
      const first = await client.create([form, schedule]);
      const { id, version } = first;
      const limit = { status: 409, code: 'HISTORY_LIMIT' };
      await assert.rejects(client.create([form, over]), limit);
      await assert.rejects(client.replace(id, version, [form, over]), limit);
      assert.deepEqual(await client.get(id), first);
      const approved = await client.approve(id, version);
      assert.equal((await client.exportReviewed(id)).total, 15030);
      await client.delete(id, approved.version);
      await assert.rejects(client.get(id), { status: 404 });
      assert.ok(workers.length >= 4, 'expected one parser worker per upload');
      assert.ok(workers.every(w => w.threadId === -1), 'parser worker still running');
    } finally { process.off('worker', track); }
  });
}

for (const [name, run] of Object.entries({ sync, orchestrator, healthcare, 'submission-api': api })) {
  await run();
  console.log('PASS @pagesignal/' + name + '@' + expected[name]);
}
