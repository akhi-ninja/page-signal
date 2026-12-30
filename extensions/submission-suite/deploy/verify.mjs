import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { exampleFiles } from '@pagesignal/submission';
import { createSubmissionClient, SubmissionApiError } from '@pagesignal/submission-client';
import contract from '../packages/api/openapi.json' with { type: 'json' };

const { BASE_URL, PAGESIGNAL_TOKEN: token } = process.env;
if (!BASE_URL || !token) throw Error('Set BASE_URL and PAGESIGNAL_TOKEN.');
const baseUrl = BASE_URL.replace(/\/?$/, '/');
const send = (url, options) => fetch(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(60_000) });
const client = createSubmissionClient({ baseUrl, token, fetch: send });
const failure = (status, code) => error =>
  error instanceof SubmissionApiError && error.status === status && error.code === code;
const fixture = async name => new File([await readFile(new URL('../test/fixtures/' + name, import.meta.url))], name);

async function verify() {
  for (const [path, expected] of [['health', { ok: true }], ['openapi.json', contract]]) {
    const response = await send(baseUrl + path);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), expected);
  }
  const denied = await send(baseUrl + 'v1/submissions', { method: 'POST' });
  assert.equal(denied.status, 401);
  assert.equal((await denied.json()).error.code, 'UNAUTHORIZED');

  const [pdf, workbook] = await Promise.all(['application.pdf', 'values.xlsx'].map(fixture));
  const rows = await client.readSov(workbook);
  assert.deepEqual(rows.map(row => row.sheet), ['Fictional A', 'Fictional B']);
  const first = await client.create(exampleFiles());
  const { id, version } = first;
  try {
    assert.equal(first.pending.length, 2);
    await assert.rejects(client.exportReviewed(id), failure(409, 'REVIEW_REQUIRED'));
    const writes = await Promise.allSettled(['A', 'B'].map(label =>
      client.decide(id, version, first.pending[0].id, { action: 'request', note: 'Confirm date ' + label })));
    assert.equal(writes.filter(write => write.status === 'fulfilled').length, 1);
    assert.ok(failure(409, 'VERSION_CONFLICT')(writes.find(write => write.status === 'rejected').reason));
    let state = await client.get(id);
    assert.equal(state.version, version + 1);
    assert.match(await client.requests(id), /Confirm date [AB]/);
    await assert.rejects(client.approve(id, version), failure(409, 'VERSION_CONFLICT'));
    await assert.rejects(client.approve(id, state.version), failure(409, 'REVIEW_REQUIRED'));
    for (const finding of first.pending) {
      state = await client.decide(id, state.version, finding.id, {
        action: 'select', index: finding.id === 'case:effectiveDate' ? 1 : 0, note: 'Synthetic verification'
      });
    }
    assert.equal(await client.requests(id), '');
    state = await client.approve(id, state.version);
    const reviewed = await client.exportReviewed(id);
    assert.equal(reviewed.status, 'reviewed');
    assert.equal(reviewed.total, 465000000);

    state = await client.replace(id, state.version, [pdf, workbook]);
    assert.equal(state.revision, first.revision + 1);
    assert.equal(state.signoff, null);
    assert.equal(state.documents[0].pageCount, 2);
    assert.deepEqual(state.documents[1].rows, rows);
    await assert.rejects(client.exportReviewed(id), failure(409, 'REVIEW_REQUIRED'));
    await client.approve(id, state.version);
    const replacement = await client.exportReviewed(id);
    assert.equal(replacement.total, 220000010);
    const sources = replacement.locations[0].fields.building.sources;
    assert.equal(sources[0].cell, 'C2');
    assert.equal(sources[1].page, 2);
  } finally {
    // A write can commit even if its response fails a check. Refresh before deleting.
    await client.delete(id, (await client.get(id)).version);
    await assert.rejects(client.get(id), failure(404, 'NOT_FOUND'));
  }
}

await verify();
console.log('PageSignal API smoke checks passed. The synthetic submission was deleted.');
