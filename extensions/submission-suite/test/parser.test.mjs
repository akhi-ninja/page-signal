import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createSubmissionServer } from '@pagesignal/submission-api';
import { createSubmissionClient } from '@pagesignal/submission-client';
import { parseUpload } from '../packages/api/parser.mjs';

test('isolated parser reads real PDF and XLSX documents and schedules over HTTP', async t => {
  const token = randomUUID();
  const server = createSubmissionServer({ principals: [{ tenant: 'A', actor: 'Reader', token }] });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const client = createSubmissionClient({ baseUrl: 'http://127.0.0.1:' + server.address().port, token });
  const fixture = async name => new File([await readFile(new URL('./fixtures/' + name, import.meta.url))], name);
  const application = await fixture('application.pdf');
  const schedule = await fixture('values.xlsx');
  const workers = [];
  const track = worker => workers.push(worker);
  process.on('worker', track);
  t.after(() => process.off('worker', track));
  const rows = await client.readSov(schedule);
  assert.deepEqual(rows.map(r => r.sheet), ['Fictional A', 'Fictional B']);
  const state = await client.create([application, schedule]);
  assert.equal(state.documents[0].pageCount, 2);
  assert.deepEqual(state.documents[1].rows, rows);
  await assert.rejects(client.replace(state.id, state.version, [new File(['invalid'], 'private.pdf')]),
    { status: 422, code: 'INVALID_DOCUMENT' });
  assert.deepEqual(await client.get(state.id), state);
  assert.equal(workers.length, 3);
  assert.ok(workers.every(worker => worker.threadId === -1));
});

test('expanded evidence is bounded before it reaches a review session', async () => {
  const csv = 'Address,TIV\n' + ('X'.repeat(4000) + ',123\n').repeat(550);
  const bytes = new TextEncoder().encode(csv);
  await assert.rejects(parseUpload('sov', [{ name: 'wide.csv', bytes }], new AbortController().signal),
    { status: 413, code: 'TOO_LARGE' });
  assert.equal(bytes.byteLength, 0); // Transferred to the worker instead of sharing host memory.
});

test('parser limits, cancellation and worker failures release slots and never copy host secrets', async t => {
  // Exercise real worker lifecycle with a deterministic stand-in for a slow or broken parser.
  const dir = await mkdtemp(join(tmpdir(), 'ps-parser-test-'));
  t.after(() => rm(dir, { force: true, recursive: true }));
  const module = join(dir, 'parser.mjs');
  await copyFile(new URL('../packages/api/parser.mjs', import.meta.url), module);
  await writeFile(join(dir, 'parse-worker.mjs'), `
    import { parentPort, resourceLimits, workerData } from 'node:worker_threads';
    if (workerData.kind === 'stall') setInterval(() => {}, 1000);
    else if (workerData.kind === 'crash') throw Error('private file contents');
    else if (workerData.kind === 'exit') process.exit(0);
    else parentPort.postMessage({ result: [process.env.PS_TEST_SECRET, process.execArgv, resourceLimits] });
  `);
  const { parseUpload: run } = await import(pathToFileURL(module));
  const controller = new AbortController();
  const signal = new AbortController().signal;
  const first = assert.rejects(run('stall', [], signal, 100), { status: 422, code: 'PARSER_LIMIT' });
  const second = assert.rejects(run('stall', [], controller.signal), { name: 'AbortError' });
  await assert.rejects(run('probe', [], signal), { status: 503, code: 'CAPACITY' });
  controller.abort();
  await Promise.all([first, second]);
  for (const kind of ['crash', 'exit']) {
    await assert.rejects(run(kind, [], signal), error =>
      error.status === 503 && error.code === 'PARSER_UNAVAILABLE' && !error.message.includes('private'));
  }
  const before = process.env.PS_TEST_SECRET;
  process.env.PS_TEST_SECRET = randomUUID();
  t.after(() => {
    if (before === undefined) delete process.env.PS_TEST_SECRET;
    else process.env.PS_TEST_SECRET = before;
  });
  const [secret, argv, limits] = await run('probe', [], signal);
  assert.equal(secret, undefined);
  assert.deepEqual(argv, []);
  assert.equal(limits.maxOldGenerationSizeMb, 128);
  assert.equal(limits.maxYoungGenerationSizeMb, 16);
  assert.equal(limits.stackSizeMb, 4);
});
