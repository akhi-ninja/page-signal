# @pagesignal/submission-langgraph

The Node.js workflow coordinates commercial property review using a compiled LangGraph StateGraph. The host supplies a checkpointer and handles sign-in, access control and file intake. The workflow uses the PageSignal review rules and waits for a human command, even for a submission with no discrepancies. It does not call a model, send correction requests or issue a policy.

Build the submission suite from source. For an outside consumer install the packed SOV, submission, review and LangGraph packages together and add the matching `@langchain/langgraph` runtime. Use fictional records to evaluate this preview.

## Example

```js
import { randomUUID } from 'node:crypto';
import { MemorySaver } from '@langchain/langgraph';
import { importDocuments } from '@pagesignal/submission/node';
import { createSubmissionWorkflow } from '@pagesignal/submission-langgraph';

const flow = createSubmissionWorkflow({ checkpointer: new MemorySaver() });
const threadId = randomUUID();
const documents = await importDocuments([
  new File(['Application\nNamed insured: Example LLC\nEffective date: 2027-01-01\nBusiness description: Bakery'], 'app.txt'),
  new File(['Address,TIV\n1 Sample Way,125000'], 'locations.csv'),
  new File(['Supplement\nEffective date: 2027-03-01'], 'supplement.txt')
]);
const opened = await flow.start(threadId, documents);
// Present opened.snapshot.pending and its page or cell evidence to the reviewer.

// In a later request, after the reviewer chooses the dated supplement.
const resolved = await flow.resume(threadId, {
  type: 'decide', expectedVersion: opened.snapshot.version,
  id: opened.snapshot.pending[0].id,
  decision: { action: 'select', index: 1, note: 'Confirmed against the signed amendment', reviewer: 'AM' }
});

// Only after a separate, explicit approval by the authenticated reviewer.
const completed = await flow.resume(threadId, {
  type: 'approve', expectedVersion: resolved.snapshot.version, reviewer: 'AM'
});
const reviewed = completed.exported;
```

## Multiple workers

Use the same `withThreadLock` policy on every worker sharing checkpoint storage. The hook receives the namespaced key `pagesignal-submission:<threadId>` for `start`, `inspect` and `resume`. Acquire exclusive access, call and await `run()` once, then release the lock. Reject on acquisition or commit failure. The workflow reads the latest version under the lock and waits for checkpoint writes before returning from `run`.

For example, a PostgreSQL host can provision one row per key in `submission_threads` before starting a case. Here the host's `db.transaction` uses read committed isolation, commits on success and rolls back on error. Its `saverFor(tx)` binds every checkpoint operation to that same transaction.

```js
const flow = createSubmissionWorkflow({
  checkpointer,
  async withThreadLock(key, run) {
    await db.transaction(async tx => {
      const { rowCount } = await tx.query(
        'SELECT thread_key FROM submission_threads WHERE thread_key = $1 FOR UPDATE', [key]
      );
      if (rowCount !== 1) throw Error('Missing thread lock.');
      await run(saverFor(tx));
    });
  }
});
```

With a separate lock service, `run()` uses the configured checkpointer. Ensure a worker that loses its lock can no longer write. If the hook skips the operation, the workflow rejects with `THREAD_LOCK_FAILED`. Lock provider errors propagate. After an uncertain commit, inspect the thread before issuing another command.

## Host responsibilities

- Store a unique, opaque thread ID for each case. Use letters, digits, underscores and hyphens, up to 128 characters. Check authorization on every call, derive reviewer identity on the server and map cases to threads privately. Thread IDs alone confer no access control.
- Call `flow.inspect(threadId)` to recover the latest snapshot with the same checkpointer. Pass the version the reviewer saw on each command. A stale version raises `VERSION_CONFLICT`. Refresh the snapshot and show the new evidence before retrying. In-process callers sharing a checkpointer reject overlapping operations on one thread. Without `withThreadLock`, this protection is local to that saver instance.
- During `needs_review`, a decision can select an allowed source, request a correction or reopen a resolved item. For `request` and `reopen`, omit the index. Requests remain pending. Submit the full corrected packet using `{ type: 'replace', expectedVersion, documents }`. Replacement starts a new revision.
- In `awaiting_approval` the reviewer can still change a decision. Only `approve` can end the workflow. The export is null until the status is `reviewed`. Completed threads are closed. Start a new thread for a later submission.
- MemorySaver loses checkpoints on process exit. Checkpoints contain parsed documents, evidence and decision history. Each resume validates the saved input and previous commands through the review SDK, so execution and storage grow with history. Bound case sizes and lifetime. For durable storage, use a trusted LangGraph saver with appropriate isolation, retention and deletion. Keep external tracing and payload logging disabled when handling sensitive evidence.
