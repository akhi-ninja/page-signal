import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { exampleFiles } from '@pagesignal/submission';
import { createSubmissionClient } from '@pagesignal/submission-client';
import { createHostedHandler } from '@pagesignal/submission-api';
import { restore } from '../deploy/session.mjs';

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

test('separate hosted instances share only authorized state, version history and signed exports', async t => {
  const token = randomUUID();
  const store = storage();
  async function instance(tenant) {
    const principals = [{ tenant, actor: 'Reviewer', token }];
    const server = createServer(createHostedHandler({ principals, maxSessions: 1 }, store));
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise(resolve => server.close(resolve)));
    return createSubmissionClient({ baseUrl: 'http://127.0.0.1:' + server.address().port, token });
  }
  const first = await instance('demo');
  const second = await instance('demo');
  const other = await instance('other');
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
