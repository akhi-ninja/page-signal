import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { MemorySaver } from '@langchain/langgraph';
import { importDocuments } from '@pagesignal/submission/node';
import { createSubmissionWorkflow } from '@pagesignal/submission-langgraph';

async function packet(name = 'Example Studio', changes = '') {
  const application = [
    'Application', 'Named insured: ' + name, 'Effective date: 2027-02-01',
    'Business description: Pottery studio', 'Location ID: 01', 'Property address: 15 Clay Ave'
  ].join('\n');
  return importDocuments([
    new File([application], 'application.txt'),
    new File(['Location ID,Address,TIV\n01,15 Clay Ave,120.50'], 'locations.csv'),
    ...(changes ? [new File([changes], 'amendment.txt')] : [])
  ]);
}

const approve = expectedVersion => ({ type: 'approve', expectedVersion, reviewer: 'AJ' });
const decide = (expectedVersion, id, action, index) => ({
  type: 'decide', expectedVersion, id, decision: {
    action, reviewer: 'Reviewer', note: 'Check the amendment', ...(index == null ? {} : { index })
  }
});

test('real LangGraph pauses a clean submission, survives workflow recreation and requires human approval', async () => {
  const checkpointer = new MemorySaver();
  const first = createSubmissionWorkflow({ checkpointer });
  const started = await first.start('clean', await packet());
  assert.equal(started.status, 'awaiting_approval');
  assert.equal(started.exported, null);
  assert.equal(started.snapshot.signoff, null);
  const second = createSubmissionWorkflow({ checkpointer });
  const restored = await second.inspect('clean');
  assert.equal(restored.snapshot.version, 1);
  assert.deepEqual(restored.snapshot.history, started.snapshot.history);
  await assert.rejects(second.resume('clean', { ...approve(1), reviewer: '  ' }));
  const complete = await second.resume('clean', approve(1));
  assert.equal(complete.status, 'reviewed');
  assert.equal(complete.exported.total, 12050);
  assert.equal(complete.exported.reviewed.reviewer, 'AJ');
  assert.equal(complete.exported.reviewed.at, complete.snapshot.signoff.at);
  assert.deepEqual(complete.snapshot.history, complete.exported.history);
  assert.equal(complete.exported.history[0].at, started.snapshot.history[0].at);
  await assert.rejects(first.resume('clean', approve(2)), /complete/);
  await assert.rejects(first.start('clean', await packet()), /exists/);
});

test('invalid and stale commands leave the same interrupt usable, and multiple decisions retain their timestamps', async () => {
  const flow = createSubmissionWorkflow({ checkpointer: new MemorySaver() });
  const docs = await packet('Example Studio', 'Supplement\nEffective date: 2027-04-01\nLocation ID: 01\nProperty address: 10 Birch St');
  const first = await flow.start('conflicts', docs);
  assert.equal(first.status, 'needs_review');
  assert.equal(first.snapshot.pending.length, 2);
  const [date, address] = first.snapshot.pending;
  await assert.rejects(flow.resume('conflicts', approve(1)));
  await assert.rejects(flow.resume('conflicts', decide(1, date.id, 'select', 50)));
  await assert.rejects(flow.resume('conflicts', { type: 'skip', expectedVersion: 1 }));
  assert.equal((await flow.inspect('conflicts')).snapshot.version, 1);
  const chosen = await flow.resume('conflicts', decide(1, date.id, 'select', 1));
  await assert.rejects(flow.resume('conflicts', decide(1, address.id, 'select', 0)), { code: 'VERSION_CONFLICT' });
  const ready = await flow.resume('conflicts', decide(2, address.id, 'select', 0));
  assert.equal(ready.status, 'awaiting_approval');
  assert.equal(ready.exported, null);
  const reopened = await flow.resume('conflicts', decide(3, address.id, 'reopen'));
  assert.equal(reopened.status, 'needs_review');
  await flow.resume('conflicts', decide(4, address.id, 'select', address.sources.findIndex(s => s.document === 'amendment.txt')));
  const { exported } = await flow.resume('conflicts', approve(5));
  assert.equal(exported.fields.effectiveDate.value, '2027-04-01');
  assert.equal(exported.locations[0].fields.propertyAddress.value, '10 Birch St');
  assert.equal(exported.findings.find(f => f.id === date.id).decision.at, chosen.snapshot.history[1].at);
  assert.deepEqual(exported.history.slice(0, 2), chosen.snapshot.history);
});

test('a correction request stays blocked until revised evidence is confirmed', async () => {
  const flow = createSubmissionWorkflow({ checkpointer: new MemorySaver() });
  const docs = await packet();
  const missing = await flow.start('correction', docs.slice(0, 1));
  const waiting = await flow.resume('correction', decide(1, missing.snapshot.pending[0].id, 'request'));
  assert.equal(waiting.snapshot.pending[0].status, 'requested');
  await assert.rejects(flow.resume('correction', approve(2)));
  const replacement = await flow.resume('correction', { type: 'replace', documents: docs, expectedVersion: 2 });
  assert.equal(replacement.status, 'awaiting_approval');
  assert.equal(replacement.exported, null);
  assert.equal(replacement.snapshot.revision, 2);
  const { exported } = await flow.resume('correction', approve(3));
  assert.equal(exported.revision, 2);
  assert.deepEqual(exported.history.map(event => event.action), ['files', 'request', 'files', 'reviewed']);
});

test('isolates threads and caller-owned input, rejects a concurrent writer on the same saver', async () => {
  assert.throws(() => createSubmissionWorkflow(), /checkpointer/);
  const checkpointer = new MemorySaver();
  const flow = createSubmissionWorkflow({ checkpointer });
  const other = createSubmissionWorkflow({ checkpointer });
  await assert.rejects(flow.inspect('no-such-thread'), /Unknown/);
  await assert.rejects(flow.start('../bad-key', await packet()), /opaque/);
  const docs = await packet('Packet A');
  const [a, b] = await Promise.all([flow.start('one', docs), other.start('two', await packet('Packet B'))]);
  docs.length = 0;
  a.snapshot.result.fields.namedInsured.value = 'mutated';
  assert.equal((await other.inspect('one')).snapshot.result.fields.namedInsured.value, 'Packet A');
  assert.equal(b.snapshot.result.fields.namedInsured.value, 'Packet B');
  const [winner, loser] = await Promise.allSettled([flow.resume('one', approve(1)), other.resume('one', approve(1))]);
  assert.equal(winner.status, 'fulfilled');
  assert.equal(loser.status, 'rejected');
  assert.match(loser.reason.message, /in progress/);
  assert.equal((await other.inspect('two')).exported, null);
});

test('independent saver wrappers serialize the full read and commit and reject a stale reviewer', async () => {
  const shared = new MemorySaver();
  let queue = Promise.resolve();
  let attempts = 0;
  function worker() {
    const checkpointer = Object.create(shared);
    let held = false;
    for (const method of ['getTuple', 'put', 'putWrites']) {
      checkpointer[method] = async (...args) => {
        assert.ok(held, method + ' began outside the lock');
        await setImmediate();
        const result = await shared[method](...args);
        assert.ok(held, method + ' finished outside the lock');
        return result;
      };
    }
    return createSubmissionWorkflow({
      checkpointer,
      async withThreadLock(key, run) {
        assert.equal(key, 'pagesignal-submission:shared');
        attempts++;
        const prior = queue;
        const next = Promise.withResolvers();
        queue = next.promise;
        await prior;
        held = true;
        try { await run(); }
        finally { held = false; next.resolve(); }
      }
    });
  }
  const a = worker();
  const b = worker();
  const docs = await packet('Example Studio', 'Supplement\nEffective date: 2027-04-01');
  const { snapshot } = await a.start('shared', docs);
  const id = snapshot.pending[0].id;
  const [first, second] = await Promise.allSettled([
    a.resume('shared', decide(snapshot.version, id, 'select', 1)),
    b.resume('shared', decide(snapshot.version, id, 'select', 0))
  ]);
  assert.equal(first.status, 'fulfilled');
  assert.equal(second.status, 'rejected');
  assert.equal(second.reason.code, 'VERSION_CONFLICT');
  const latest = await b.inspect('shared');
  assert.deepEqual(latest, first.value);
  assert.equal(latest.snapshot.version, snapshot.version + 1);
  assert.equal(attempts, 4);
});

test('failed or skipped lock acquisition never touches the saver or leaves a usable callback', async () => {
  const checkpointer = new MemorySaver();
  assert.throws(() => createSubmissionWorkflow({ checkpointer, withThreadLock: null }), /withThreadLock/);
  const docs = await packet();
  const original = createSubmissionWorkflow({ checkpointer });
  const opened = await original.start('protected', docs);
  let late;
  let reads = 0;
  const read = checkpointer.getTuple.bind(checkpointer);
  checkpointer.getTuple = (...args) => { reads++; return read(...args); };
  const blocked = createSubmissionWorkflow({
    checkpointer,
    async withThreadLock() { throw Error('Lock unavailable'); }
  });
  await assert.rejects(blocked.start('new', docs), /Lock unavailable/);
  await assert.rejects(blocked.inspect('protected'), /Lock unavailable/);
  await assert.rejects(blocked.resume('protected', approve(1)), /Lock unavailable/);
  const skipped = createSubmissionWorkflow({
    checkpointer,
    async withThreadLock(_, run) { late = run; }
  });
  await assert.rejects(skipped.resume('protected', approve(1)), { code: 'THREAD_LOCK_FAILED' });
  assert.throws(() => late(), { code: 'THREAD_LOCK_FAILED' });
  assert.equal(reads, 0);
  assert.deepEqual(await original.inspect('protected'), opened);
  await assert.rejects(original.inspect('new'), /Unknown/);
});

test('a transaction-scoped saver supplies every read and write, and commit errors propagate', async () => {
  const checkpointer = new MemorySaver();
  const transaction = new MemorySaver();
  const flow = createSubmissionWorkflow({
    checkpointer,
    async withThreadLock(_, run) { await run(transaction); }
  });
  await flow.start('transaction', await packet());
  const reviewed = await flow.resume('transaction', approve(1));
  assert.deepEqual(await flow.inspect('transaction'), reviewed);
  await assert.rejects(createSubmissionWorkflow({ checkpointer }).inspect('transaction'), /Unknown/);
  const failing = createSubmissionWorkflow({
    checkpointer,
    async withThreadLock(_, run) {
      await run(new MemorySaver());
      throw Error('Commit failed');
    }
  });
  await assert.rejects(failing.start('discarded', await packet()), /Commit failed/);
  await assert.rejects(flow.inspect('discarded'), /Unknown/);
});

test('every signed checkpoint already contains its approved export', async () => {
  const checkpointer = new MemorySaver();
  const flow = createSubmissionWorkflow({ checkpointer });
  await flow.start('atomic', await packet());
  const complete = await flow.resume('atomic', approve(1));
  let signed = 0;
  for await (const { checkpoint } of checkpointer.list({ configurable: { thread_id: 'pagesignal-submission:atomic' } })) {
    const { snapshot, exported } = checkpoint.channel_values;
    if (!snapshot?.signoff) {
      assert.ok(!exported);
      continue;
    }
    signed++;
    assert.deepEqual(exported, complete.exported);
    assert.deepEqual(exported.reviewed, snapshot.signoff);
  }
  assert.ok(signed > 0);
});

test('inspect recovers a legacy approval interrupted before export without accepting a second approval', async () => {
  const original = new MemorySaver();
  const flow = createSubmissionWorkflow({ checkpointer: original });
  const docs = await packet('Example Studio', 'Supplement\nEffective date: 2027-04-01');
  const opened = await flow.start('recovery', docs);
  await flow.resume('recovery', decide(1, opened.snapshot.pending[0].id, 'select', 1));
  const complete = await flow.resume('recovery', approve(2));

  // The earlier two-node workflow could persist signoff before the export node ran.
  const config = { configurable: { thread_id: 'pagesignal-submission:recovery', checkpoint_ns: '' } };
  const { checkpoint, metadata } = await original.getTuple(config);
  checkpoint.channel_values.exported = null;
  const checkpointer = new MemorySaver();
  await checkpointer.put(config, checkpoint, metadata, checkpoint.channel_versions);
  const restored = createSubmissionWorkflow({ checkpointer });
  const recovered = await restored.inspect('recovery');
  assert.equal(recovered.status, 'reviewed');
  assert.deepEqual(recovered.exported, complete.exported);
  assert.deepEqual(recovered.snapshot.history, complete.snapshot.history);
  await assert.rejects(restored.resume('recovery', approve(3)), /complete/);
  assert.deepEqual(await restored.inspect('recovery'), recovered);
});
