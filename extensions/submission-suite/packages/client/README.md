# @pagesignal/submission-client

Typed fetch client for the standalone PageSignal submission API. Use the service root before `/v1`. Supply a trusted credential on the server. Keep long-lived service credentials out of browser code.

```js
import { createSubmissionClient } from '@pagesignal/submission-client';
import { exampleFiles } from '@pagesignal/submission';

const api = createSubmissionClient({
  baseUrl: 'http://127.0.0.1:8787',
  token: () => process.env.PAGESIGNAL_TOKEN
});
const files = exampleFiles();
const rows = await api.readSov(files[2]);
const view = await api.create(files);
const next = await api.decide(view.id, view.version, view.pending[0].id, {
  action: 'request', note: 'Please verify the effective date.'
});
console.log(rows.length, next.version, await api.requests(view.id));
```

Supply `File` objects. The client encodes the upload and the server derives reviewer identity from the bearer token. Each method accepts an optional final `AbortSignal`. Use HTTPS outside loopback.

- Read the latest evidence with `get(id)`. Use `replace(id, version, files)` to import a corrected packet.
- Pass the latest version to `decide(id, version, findingId, decision)`. A `select` action needs an allowed source index. A `request` or `reopen` takes a note only.
- Use `approve(id, version)` on explicit signoff, then `exportReviewed(id)`. Use `delete(id, version)` to discard the case.
- HTTP failures raise `SubmissionApiError` with `status` and `code`. On `VERSION_CONFLICT` load the latest snapshot and review the changed evidence before resubmitting.
