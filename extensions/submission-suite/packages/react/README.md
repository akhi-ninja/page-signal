# @pagesignal/submission-react

React 18 and 19 component for local property submission review. Supply the same `ReviewSession` instance across renders. Create it in a file selection handler with `new ReviewSession(await importDocuments(Array.from(files)))` using the review and submission SDKs.

```jsx
import { SubmissionReview } from '@pagesignal/submission-react';
import '@pagesignal/submission-ui/style.css';

export function ReviewPanel({ session, reviewer, onSave, onChange, onError }) {
  return <SubmissionReview
    session={session} reviewer={reviewer}
    onChange={onChange} onError={onError} onExport={onSave}
  />;
}
```

The optional `version` prop refreshes evidence after an external edit. Pass the latest snapshot version. `onChange` receives a snapshot, `onError` receives an Error, and `onExport` receives the reviewed JSON object after explicit signoff. The host handles persistence and delivery. Import the optional shared stylesheet from `@pagesignal/submission-ui`.
