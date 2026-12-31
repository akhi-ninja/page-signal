import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { exampleFiles } from '@pagesignal/submission';
import { createSubmissionClient } from '@pagesignal/submission-client';
import { createHostedHandler, createSubmissionServer } from '@pagesignal/submission-api';
import { configuredPrincipals } from '../deploy/principals.mjs';
import { restore } from '../packages/api/session.mjs';

function storage() {
  const records = new Map();
  const serialize = ({ documents, history }) => JSON.stringify({ documents, history });
  return {
    async create(id, tenant, expires, view, limit) {
      if (records.size >= limit) return false;
      records.set(id, { tenant, expires, data: serialize(view) });
      return true;
    },
    async read(id, tenant) {
      const entry = records.get(id);
      if (!entry || entry.tenant !== tenant) return;
      return { ...entry, session: restore(JSON.parse(entry.data)) };
    },
    async commit(id, entry, next) {
      const current = records.get(id);
      if (!current || current.data !== entry.data) return false;
      if (next) current.data = serialize(next);
      else records.delete(id);
      return true;
    }
  };
}

async function instance(t, tenant, store) {
  const token = randomUUID();
  const options = { principals: [{ tenant, actor: 'Reviewer', token }], maxSessions: 1, requestsPerMinute: 600, uploadsPerMinute: 300 };
  const server = store ? createServer(createHostedHandler(options, store)) : createSubmissionServer(options);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  return createSubmissionClient({ baseUrl: 'http://127.0.0.1:' + server.address().port, token });
}

test('separate hosted instances share only authorized state, version history and signed exports', async t => {
  const store = storage();
  const first = await instance(t, 'demo', store);
  const second = await instance(t, 'demo', store);
  const other = await instance(t, 'other', store);
  let state = await first.create(exampleFiles());
  const { id } = state;
  await assert.rejects(other.get(id), { status: 404 });
  await assert.rejects(second.create(exampleFiles()), { status: 503 });
  for (let revision = 1; revision <= 2; revision++) {
    if (revision > 1) state = await first.replace(id, state.version, exampleFiles());
    assert.equal(state.revision, revision);
    await assert.rejects(second.exportReviewed(id), { status: 409 });
    for (const finding of state.pending) {
      state = await second.decide(id, state.version, finding.id, { action: 'select', index: 0, note: 'Checked' });
      assert.deepEqual(await first.get(id), state);
    }
    state = await first.approve(id, state.version);
    const exported = await second.exportReviewed(id);
    assert.deepEqual(exported.history, state.history);
    assert.deepEqual(exported.reviewed, state.signoff);
    assert.deepEqual(exported.findings, state.result.findings);
    assert.equal(exported.revision, revision);
    assert.equal(exported.total, 465000000);
  }
  await first.delete(id, state.version);
  await assert.rejects(second.get(id), { status: 404 });
});

const application = 'Application\nNamed insured: Sample LLC\nEffective date: 2027-01-01\nBusiness description: Bakery';
function discrepancies(count) {
  const rows = Array.from({ length: count }, (_, i) => (i + 1) + ',' + (i + 1) + ' Main St,100,10,10,130');
  return [
    new File([application], 'app.txt'),
    new File(['Location ID,Address,Building,Contents,Business Income,TIV\n', rows.join('\n')], 'sov.csv')
  ];
}

for (const mode of ['local', 'hosted']) {
  test(mode + ' reserves space for open findings and approval before accepting a packet', async t => {
    const client = await instance(t, 'demo', mode === 'hosted' ? storage() : undefined);
    const limit = { status: 409, code: 'HISTORY_LIMIT' };
    await assert.rejects(client.create(discrepancies(255)), limit);
    const state = await client.create(discrepancies(254));
    assert.equal(state.pending.length, 254);
    await assert.rejects(client.replace(state.id, state.version, discrepancies(254)), limit);
    assert.deepEqual(await client.get(state.id), state);
    const revised = await client.replace(state.id, state.version, discrepancies(253));
    assert.equal(revised.pending.length, 253);
  });

  test(mode + ' checks reopened and recalculated findings without spending the last approval slot', async t => {
    const client = await instance(t, 'demo', mode === 'hosted' ? storage() : undefined);
    const files = [
      new File([application, '\nLocation ID: A\nBuilding value: 110'], 'app.txt'),
      new File(['Location ID,Address,Building,Contents,Business Income,TIV\nA,1 Main St,100,10,10,120'], 'sov.csv')
    ];
    let state = await client.create(files);
    const { id } = state;
    const decide = (action, index) => client.decide(id, state.version, 'row:0:building', { action, index, note: 'Checked' });
    const limit = { status: 409, code: 'HISTORY_LIMIT' };
    // Use real revisions so the hosted path also exercises its persisted history offset.
    for (let i = 1; i < 251; i++) state = await client.replace(id, state.version, files);
    state = await decide('select', 0);
    state = await client.approve(id, state.version);
    state = await decide('reopen');
    assert.equal(state.history.length, 254);
    await assert.rejects(decide('request'), limit);
    await assert.rejects(decide('select', 1), limit); // 110 + 10 + 10 would open a new TIV conflict.
    await assert.rejects(client.replace(id, state.version, files), limit);
    assert.deepEqual(await client.get(id), state);
    state = await decide('select', 0);
    await assert.rejects(decide('reopen'), limit);
    assert.deepEqual(await client.get(id), state);
    state = await client.approve(id, state.version);
    assert.equal(state.history.length, 256);
    await assert.rejects(client.replace(id, state.version, files), limit);
    assert.deepEqual((await client.exportReviewed(id)).history, state.history);
  });
}

test('hosted reviewer configuration preserves single identities and fails closed on ambiguity', () => {
  const token = randomUUID();
  const legacy = { PAGESIGNAL_TOKEN: token, PAGESIGNAL_TENANT: 'one', PAGESIGNAL_ACTOR: 'Sam' };
  assert.deepEqual(configuredPrincipals(legacy), [{ tenant: 'one', actor: 'Sam', token }]);
  const reviewer = { tenant: 'one', actor: 'Sam', token, readOnly: false };
  const env = entries => ({ PAGESIGNAL_PRINCIPALS_JSON: JSON.stringify(entries) });
  const setup = config => createHostedHandler({ principals: configuredPrincipals(config) }, storage());
  for (const config of [
    {}, env([]), env(null), env([null]), { ...legacy, ...env([reviewer]) },
    { ...legacy, CRON_SECRET: token }, { ...env([reviewer]), CRON_SECRET: token },
    env([reviewer, { ...reviewer, token: randomUUID() }]),
    env([reviewer, { ...reviewer, actor: 'Lee' }]),
    env([{ ...reviewer, token: 'invalid' }]), env([{ ...reviewer, actor: ' ' }]),
    env([{ ...reviewer, readOnly: undefined }]), env([{ ...reviewer, readOnly: 'false' }]),
    env([{ ...reviewer, role: 'admin' }]), { PAGESIGNAL_PRINCIPALS_JSON: token }
  ]) {
    assert.throws(() => setup(config), error => !error.message.includes(token));
  }
});

test('hosted credentials separate readers, reviewers and tenants and attribute each decision', async t => {
  const roles = [
    { tenant: 'one', actor: 'Sam', token: randomUUID(), readOnly: false },
    { tenant: 'one', actor: 'Lee', token: randomUUID(), readOnly: false },
    { tenant: 'one', actor: 'Jo', token: randomUUID(), readOnly: true },
    { tenant: 'two', actor: 'Sam', token: randomUUID(), readOnly: false }
  ];
  const principals = configuredPrincipals({ PAGESIGNAL_PRINCIPALS_JSON: JSON.stringify(roles) });
  const server = createServer(createHostedHandler({ principals }, storage()));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const baseUrl = 'http://127.0.0.1:' + server.address().port;
  const [first, second, reader, other] = roles.map(({ token }) => createSubmissionClient({ baseUrl, token }));
  let state = await first.create(exampleFiles());
  const { id } = state;
  await assert.rejects(other.get(id), { status: 404 });
  await assert.rejects(reader.delete(id, state.version), { status: 403 });
  await assert.rejects(reader.decide(id, state.version, state.pending[0].id,
    { action: 'select', index: 0, note: 'Read only' }), { status: 403 });
  for (const item of state.pending) {
    state = await first.decide(id, state.version, item.id, { action: 'select', index: 0, note: 'Reviewed' });
  }
  await assert.rejects(reader.approve(id, state.version), { status: 403 });
  await second.approve(id, state.version);
  const reviewed = await reader.exportReviewed(id);
  assert.deepEqual(reviewed.history.filter(e => e.action === 'select').map(e => e.reviewer), ['Sam', 'Sam']);
  assert.equal(reviewed.reviewed.reviewer, 'Lee');
  for (const { token } of roles) assert.ok(!JSON.stringify(reviewed).includes(token));
});
