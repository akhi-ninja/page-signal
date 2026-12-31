import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { SyncDatabase, SyncRequestError, httpTransport } from '../src/index.ts';
import { applyMutation, demoScope, pull, pullWithCheckpoint, schema } from '../server/store.mjs';

Object.defineProperty(navigator, 'locks', {
  value: { request: (_name, _options, run) => run() },
});

test('offline reload, retry, conflict recovery, and tombstones across clients', async (t) => {
  const postgres = new PGlite();
  await postgres.exec(schema);
  t.after(() => postgres.close());
  const transport = {
    push: (mutation) => postgres.transaction((tx) => applyMutation(tx, demoScope, mutation)),
    pull: (cursor) => pull(postgres, demoScope, cursor),
  };
  const open = (name) => {
    const db = new SyncDatabase(name);
    t.after(() => db.close());
    return db;
  };
  const first = open('first');
  await first.collection('items').put('x', { quantity: 1 });
  first.close();
  const left = open('first');
  const right = open('second');
  const local = left.collection('items');
  const remote = right.collection('items');
  const quantity = async (collection) => (await collection.list()).records[0]?.value.quantity;
  assert.equal(await quantity(local), 1);

  await assert.rejects(left.sync({
    ...transport,
    push: async (mutation) => {
      await transport.push(mutation);
      throw new Error('response lost after commit');
    },
  }), /response lost/);
  assert.equal(await left.sync(transport), undefined);
  assert.equal((await transport.pull('0')).changes.length, 1);
  await right.sync(transport);
  assert.equal(await quantity(remote), 1);

  await local.put('x', { quantity: 2 });
  await local.put('x', { quantity: 3 });
  await remote.put('x', { quantity: 4 });
  await right.sync(transport);
  await left.sync(transport);
  const { conflicts } = await local.list();
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].local.value.quantity, 3);
  assert.equal(conflicts[0].remote.value.quantity, 4);
  assert.equal(await quantity(local), 4);
  await local.resolve('x', conflicts[0].local.value);
  await left.sync(transport);
  await right.sync(transport);
  assert.equal(await quantity(remote), 3);
  assert.deepEqual((await local.list()).conflicts, []);

  await remote.remove('x');
  await right.sync(transport);
  await left.sync(transport);
  assert.equal(await quantity(local), undefined);
  assert.equal((await transport.pull('0')).changes.at(-1).value, null);
});

test('writes made during a push remain queued for the next pass', async (t) => {
  const db = new SyncDatabase('during-push');
  t.after(() => db.close());
  const notes = db.collection('notes');
  let unblock;
  let start;
  const started = new Promise((resolve) => { start = resolve; });
  const gate = new Promise((resolve) => { unblock = resolve; });
  const sent = [];
  const transport = {
    push: async (mutation) => {
      sent.push(mutation);
      if (sent.length === 1) {
        start();
        await gate;
      }
      return { ok: true };
    },
    pull: async (cursor) => ({ cursor, changes: [] }),
  };
  await notes.put('a', { text: 'first' });
  const sync = db.sync(transport);
  await started;
  try {
    await notes.put('a', { text: 'second' });
  } finally {
    unblock();
  }
  await sync;
  assert.equal((await notes.list()).records[0].value.text, 'second');
  assert.equal(sent.length, 1);
  await db.sync(transport);
  assert.equal(sent[1].expected, sent[0].revision);
});

test('automatic sync recovers an offline queue, retries transient errors, and pauses for credentials', async (t) => {
  let online = false;
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online });
  const browser = new EventTarget();
  globalThis.window = browser;
  const db = new SyncDatabase('automatic');
  t.after(() => db.close());
  const notes = db.collection('notes');
  const statuses = [];
  let allowed = false;
  let pushes = 0;
  let pulls = 0;
  const control = db.startAutoSync({
    push: async () => {
      pushes++;
      if (pushes === 1) throw new SyncRequestError(503);
      if (!allowed) throw new SyncRequestError(401);
      return { ok: true };
    },
    pull: async (cursor) => {
      pulls++;
      return { cursor, changes: [] };
    },
  }, (status) => statuses.push(status.state));
  const waitFor = async (predicate) => {
    for (let attempt = 0; attempt < 300; attempt++) {
      if (predicate()) return;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    assert.fail(`Unexpected sync states: ${statuses.join(', ')}`);
  };

  await notes.put('a', { text: 'queued offline' });
  assert.equal(statuses.at(-1), 'offline');
  assert.equal(pushes, 0);
  online = true;
  browser.dispatchEvent(new Event('online'));
  await waitFor(() => statuses.includes('blocked'));
  assert.equal(pushes, 2);
  assert.ok(statuses.includes('retrying'));
  assert.equal((await notes.list()).records[0].value.text, 'queued offline');

  allowed = true;
  browser.dispatchEvent(new Event('online'));
  assert.equal(pushes, 2);
  control.retry();
  await waitFor(() => statuses.at(-1) === 'idle');
  assert.equal(pushes, 3);
  assert.equal(pulls, 1);
  control.stop();
  await db.sync({ push: async () => assert.fail('Acknowledged mutation was sent again'),
    pull: async (cursor) => ({ cursor, changes: [] }) });
});

test('stopping during a push keeps the mutation available for a later session', async (t) => {
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
  globalThis.window = new EventTarget();
  const db = new SyncDatabase('stop-automatic');
  t.after(() => db.close());
  await db.collection('notes').put('a', { text: 'pending' });
  let started;
  const pushing = new Promise((resolve) => { started = resolve; });
  let revision;
  const control = db.startAutoSync({
    push: (mutation, signal) => {
      revision = mutation.revision;
      started();
      return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
    },
    pull: async () => assert.fail('Stopped pass should not pull'),
  });
  await pushing;
  control.stop();
  await db.sync({
    push: async (mutation) => {
      assert.equal(mutation.revision, revision);
      return { ok: true };
    },
    pull: async (cursor) => ({ cursor, changes: [] }),
  });
});

test('rewound and reused checkpoints rebuild the cache while retaining queued edits and tombstones', async (t) => {
  delete globalThis.window;
  const original = new PGlite();
  await original.exec(schema);
  const restored = new PGlite();
  t.after(async () => {
    await original.close();
    await restored.close();
  });
  await restored.exec(schema);
  const { id: history } = (await original.query('SELECT id FROM sync_history')).rows[0];
  await restored.query('UPDATE sync_history SET id = $1', [history]);
  let postgres = original;
  const transport = {
    checkpointRecovery: true,
    push: (mutation) => postgres.transaction((tx) => applyMutation(tx, demoScope, mutation)),
    pull: (cursor, _signal, proof) => pullWithCheckpoint(postgres, demoScope, cursor, proof?.history, proof?.revision),
  };
  const db = new SyncDatabase('restore-recovery');
  const second = new SyncDatabase('restore-recovery-second');
  t.after(() => { db.close(); second.close(); });
  const items = db.collection('items');
  const otherItems = second.collection('items');
  const mutation = (id, value, expected = null) => ({ collection: 'items', id, value, expected, revision: crypto.randomUUID() });
  const put = (db, edit) => db.transaction((tx) => applyMutation(tx, demoScope, edit));
  const base = mutation('a', { quantity: 1 });
  const present = mutation('gone', { quantity: 1 });
  const deleted = mutation('gone', null, present.revision);
  for (const database of [original, restored]) {
    await put(database, base);
    await put(database, present);
    await put(database, deleted);
  }
  const old = mutation('a', { quantity: 2 }, base.revision);
  await put(original, old);
  await put(original, mutation('post-backup', { quantity: 1 }));
  await db.sync(transport);
  await second.sync(transport);
  await items.put('a', { quantity: 3 });
  await items.put('queued', { quantity: 4 });

  postgres = restored;
  await put(restored, mutation('unrelated-1', { quantity: 1 }));
  await put(restored, mutation('unrelated-2', { quantity: 2 }));
  const stale = (await original.query('SELECT revision FROM scoped_sync_changes WHERE cursor = 5')).rows[0];
  const result = await pullWithCheckpoint(restored, demoScope, '5', history, stale.revision);
  assert.equal(result.reset, true);
  assert.equal((await pullWithCheckpoint(restored, demoScope, '6', history)).reset, true);
  await db.sync(transport);
  await second.sync(transport);
  const recovered = await items.list();
  assert.equal(recovered.records.some(({ id }) => id === 'post-backup' || id === 'gone'), false);
  assert.equal(recovered.records.find(({ id }) => id === 'queued').value.quantity, 4);
  assert.equal(recovered.records.find(({ id }) => id === 'a').value.quantity, 1);
  assert.equal(recovered.conflicts[0].local.value.quantity, 3);
  assert.equal(recovered.conflicts[0].remote.revision, base.revision);
  assert.equal((await otherItems.list()).records.find(({ id }) => id === 'queued').value.quantity, 4);

  await restored.query('UPDATE sync_history SET id = gen_random_uuid()');
  await items.resolve('a', { quantity: 3 });
  await db.sync(transport);
  assert.equal((await items.list()).records.find(({ id }) => id === 'a').value.quantity, 3);
  assert.deepEqual((await items.list()).conflicts, []);
});

test('HTTP sync preserves oversized edits across reload and lets unrelated writes through', async (t) => {
  const old = new SyncDatabase('large-writes');
  const oversized = { text: '界'.repeat(22000) }; // Less than 64 KiB in characters, more in UTF-8.
  await old.collection('notes').put('existing', oversized);
  old.close();

  const db = new SyncDatabase('large-writes');
  t.after(() => db.close());
  const notes = db.collection('notes');
  await notes.put('new', oversized);
  await notes.put('new', { text: 'latest local draft' });
  await notes.put('other', { text: 'ok' });
  const base = { collection: 'notes', id: 'existing', revision: crypto.randomUUID(), value: { text: 'server' } };
  const sent = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.pathname === '/pull') {
      return Response.json({ cursor: '1', changes: url.searchParams.get('cursor') === '0' ? [base] : [] });
    }
    sent.push(JSON.parse(options.body));
    return Response.json({ ok: true });
  });
  const transport = httpTransport('https://sync.example', () => 'demo');
  await db.sync(transport);
  assert.deepEqual(sent.map(edit => edit.id), ['other']);
  const { records, conflicts } = await notes.list();
  assert.deepEqual(records.find(record => record.id === 'existing').value, base.value);
  assert.equal(conflicts.length, 2);
  const existing = conflicts.find(conflict => conflict.id === 'existing');
  assert.equal(existing.reason, 'mutation_too_large');
  assert.deepEqual(existing.local.value, oversized);
  assert.deepEqual(existing.remote, base);
  const fresh = conflicts.find(conflict => conflict.id === 'new');
  assert.equal(fresh.remote, null);
  assert.equal(fresh.local.value.text, 'latest local draft');

  await notes.resolve('existing', { text: 'shorter' });
  await notes.resolve('new', fresh.local.value);
  await db.sync(transport);
  assert.equal(sent[1].expected, base.revision);
  assert.equal(sent[1].value.text, 'shorter');
  assert.equal(sent[2].expected, null);
  assert.equal(sent[2].value.text, 'latest local draft');
  assert.deepEqual((await notes.list()).conflicts, []);
});

test('only a built-in HTTP push size error becomes a recoverable conflict', async (t) => {
  const db = new SyncDatabase('http-status');
  t.after(() => db.close());
  const notes = db.collection('notes');
  await notes.put('a', { text: 'retain me' });
  const custom = {
    push: async () => { throw new SyncRequestError(413); },
    pull: async cursor => ({ cursor, changes: [] }),
  };
  await assert.rejects(db.sync(custom), { status: 413 });
  const transport = httpTransport('https://sync.example', () => 'demo');
  let failPull = true;
  let status = 503;
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.pathname === '/pull') {
      return failPull ? new Response(null, { status: 413 }) : Response.json({ cursor: '0', changes: [] });
    }
    return new Response(null, { status });
  });
  await assert.rejects(db.sync(transport), { status: 413 });
  failPull = false;
  await assert.rejects(db.sync(transport), { status: 503 });
  assert.deepEqual((await notes.list()).conflicts, []);
  status = 413;
  await db.sync(transport);
  const [conflict] = (await notes.list()).conflicts;
  assert.equal(conflict.reason, 'mutation_too_large');
  assert.equal(conflict.local.value.text, 'retain me');
  await notes.resolve('a');
  assert.deepEqual(await notes.list(), { records: [], conflicts: [] });
});
