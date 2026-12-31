# @pagesignal/submission-ui

Mount a human review workspace inside a dedicated browser element. The host supplies a `ReviewSession` from `@pagesignal/review` and the current reviewer. The component displays source references, location values, discrepancies, decisions and review history. It makes no network requests.

```js
import { importDocuments } from '@pagesignal/submission';
import { ReviewSession } from '@pagesignal/review';
import { mountSubmissionReview } from '@pagesignal/submission-ui';
import '@pagesignal/submission-ui/style.css';

export async function showReview(host, files, reviewer, save) {
  const session = new ReviewSession(await importDocuments(Array.from(files)));
  const view = mountSubmissionReview(host, {
    session, reviewer,
    onChange: snapshot => console.info(snapshot.pending.length, 'items pending'),
    onError: error => console.warn(error.message),
    onExport: save
  });
  return () => view.destroy();
}
```

Use fictional labelled TXT and values-only CSV or XLSX files for evaluation. For text PDFs, supply an explicit PDF reader to `importDocuments` as described in the submission SDK.

Each finding keeps its own unsaved reason while you switch between discrepancies. Saving a decision clears that finding's draft. Signing off, replacing the files, switching sessions or reviewers, and unmounting clear all drafts. Drafts stay in the current view and do not enter the review history.

A correction request stays pending until reviewed or replaced. The host decides how to send requests from `session.requests()`. The **Export JSON** button requires both approval and an `onExport` callback. It passes a detached object to your callback. Save or stringify it in the host. Reviewer names come from your application and the session stores data in memory.

Call `view.update(options)` with the complete next options when switching sessions or reviewers. Call `view.refresh()` after editing that session outside the UI. A stale action is rejected and refreshes the evidence. Always call `destroy()` on unmount. The stylesheet is optional and scoped to `.ps-review`.
