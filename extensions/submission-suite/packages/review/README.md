# @pagesignal/review

Manage a local human review of the documents returned by `@pagesignal/submission`. Each change requires the version the reviewer saw. The session owns a copy of its inputs and returns detached snapshots.

```js
import { exampleFiles, importDocuments } from '@pagesignal/submission';
import { ReviewSession } from '@pagesignal/review';

const review = new ReviewSession(await importDocuments(exampleFiles()));
const view = review.snapshot();
const finding = view.pending[0];
const next = review.decide(finding.id, {
  action: 'request', note: 'Please confirm the effective date.', reviewer: 'AB'
}, view.version);
console.log(next.version, review.requests());
```

Show the current `sources` for each finding. To choose evidence supply `action: 'select'`, an `index` from `allowed`, a reason in `note` and a `reviewer`. A finding without allowed sources needs corrected documents. Use `action: 'reopen'` to reconsider a decision. Requests stay pending and no messages are sent.

`review.replace(documents, version)` starts a new revision, clears active decisions and resets approval. History remains available. A stale version throws `VersionConflict`. Refresh the snapshot and check the evidence again before retrying.

After all discrepancies are resolved, call `review.approve(reviewer, version)` on explicit signoff. Only then will `review.exportReviewed()` return a reviewed JSON object. An edit invalidates approval. The host supplies reviewer identity, storage and access control.
