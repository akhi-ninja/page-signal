# @pagesignal/submission-api

A standalone Node.js 24.14+ REST service for reviewing fictional commercial property submissions. It uses the SOV, submission and review SDKs and has no hosted account or database dependencies. It does not register routes on the existing PageSignal server.

Install the server with `npm install --save-exact @pagesignal/submission-api@2.1.0-preview.2`. The matching review, SOV, submission and client packages remain at `2.1.0-preview.1`.

## Start locally

From the built submission suite workspace, set `PAGESIGNAL_TOKEN`, `PAGESIGNAL_TENANT` and `PAGESIGNAL_ACTOR` in the server environment. Use a unique randomly generated bearer token of 24–256 printable ASCII characters without spaces. Keep it out of source control, browser bundles and logs. Run `npm start` to listen on `127.0.0.1` using `PORT` or 8787.

To embed the server and provide additional identities, configure principals from trusted server-side settings.

```js
import { createSubmissionServer } from '@pagesignal/submission-api';

const server = createSubmissionServer({
  principals: [
    { tenant: 'demo', actor: 'reviewer', token: process.env.REVIEW_TOKEN },
    { tenant: 'demo', actor: 'observer', token: process.env.OBSERVER_TOKEN, readOnly: true }
  ],
  ttlMs: 900_000,
  maxSessions: 16,
  requestsPerMinute: 120,
  uploadsPerMinute: 20
});
server.listen(8787, '127.0.0.1');
```

A principal can inspect all submissions and signed exports within its own tenant. Read-only principals can use only GET. Cross-tenant lookups return 404. The service derives reviewer identity from the token. It rejects caller-supplied identity fields and accepts only source files for intake.

## HTTP contract

`GET /health` and `GET /openapi.json` are public. Send `Authorization: Bearer <token>` for all other operations and `Content-Type: application/json` for POST and PUT. The [OpenAPI 3.1 contract](./openapi.json) is included in the package.

| Method | Path | Request and response |
| --- | --- | --- |
| POST | /v1/sov | One file object. Returns parsed XLSX or CSV rows without creating a session. |
| POST | /v1/submissions | `{ files }` creates a submission and returns a snapshot with its ID and version. |
| GET | /v1/submissions/{id} | Current snapshot with evidence, findings, decisions, review history and signoff. |
| PUT | /v1/submissions/{id} | `{ version, files }` replaces the entire file set and resets decisions and signoff. |
| POST | /v1/submissions/{id}/decisions | `{ version, id, action, note, index? }`. Body ID identifies a finding. Actions are `select`, `request` or `reopen`. Only selections require an allowed source index. |
| GET | /v1/submissions/{id}/requests | Returns `{ text }` with pending requests. No messages are sent. |
| POST | /v1/submissions/{id}/approve | `{ version }` signs off when no findings remain pending and the schedule has a total. |
| GET | /v1/submissions/{id}/export | Reviewed JSON for the signed revision only. Normalized amounts use integer USD cents. |
| DELETE | /v1/submissions/{id}?version=N | Discards the current session and returns 204. |

Each file object contains a plain `name` with its extension and standard padded `base64`. For example, the following code runs in a Node client with two fictional local files.

```js
import { readFile } from 'node:fs/promises';

const files = await Promise.all(['application.pdf', 'locations.xlsx'].map(async name => ({
  name, base64: await readFile(name, 'base64')
})));
const response = await fetch('http://127.0.0.1:8787/v1/submissions', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    Authorization: 'Bearer ' + process.env.PAGESIGNAL_TOKEN
  },
  body: JSON.stringify({ files })
});
const data = await response.json();
if (!response.ok) throw Error(data.error.code);
console.log(data.version, data.pending.length);
```

Successful writes return the new snapshot except for deletion. Use its `version`, which increments with every change. The separate `revision` tracks changes to the document set. A 409 `VERSION_CONFLICT` requires fetching the latest snapshot and checking evidence again. A 409 `REVIEW_REQUIRED` blocks premature approval or export. Errors return `{ error: { code, message } }`.

## Limits and recovery

- One handler accepts four concurrent requests. Each tenant has 16 session slots, 120 authenticated requests and 20 uploads per rolling minute by default. Uploads also count as requests. Reduce traffic after `429 RATE_LIMIT` and honor `Retry-After`. Capacity exhaustion returns 503. Protect public routes and failed sign-ins with an upstream limiter.
- Each session expires 15 minutes after creation by default. Sessions have 256 history entries. The server reserves room for each open finding and final approval. The first upload leaves room for 254 open findings. A `409 HISTORY_LIMIT` leaves the previous state intact. Correct the source or split the case.
- Upload up to 10 files of 5 MiB each. Encoded JSON requests may reach 16 MiB for submissions, 8 MiB for SOV and 32 KiB for review operations. The service limits parsed evidence and serialized JSON responses to 4 MiB each. Oversized responses fail with `413 TOO_LARGE` before a change is saved. The hosting provider may impose smaller request limits.
- Use labelled text PDFs or TXT and values-only XLSX or CSV schedules. Review supports up to 1,000 locations. Scans need a text layer. Unsupported data returns 422 and leaves the previous revision intact.
- Uploads use up to two concurrent worker threads per process. Each has a ten-second deadline, an empty environment and a V8 old-generation limit of 128 MiB. `422 PARSER_LIMIT` indicates a resource limit. Workers share the host process and its permissions. V8 heap limits exclude native allocations. Use separate restricted processes or containers for untrusted uploads.

## Durable hosting

`createSubmissionServer` uses process memory and loses all state on restart. For multiple replicas, use the HTTP handler with a trusted, private storage adapter.

```js
import { createServer } from 'node:http';
import { createHostedHandler } from '@pagesignal/submission-api';
import { createDurableStore } from '@pagesignal/submission-api/durable';

export function createReviewHost(principals, storage) {
  const store = createDurableStore(storage, { auditDays: 30 });
  const server = createServer(createHostedHandler({ principals }, store));
  return { server, cleanup: () => store.cleanup() };
}
```

Implement `ConditionalStorage` from the durable entry point. Reads must be fresh and include an opaque version. Writes without a version must atomically create a missing key. Writes and removals with a version must match that version. Return false on a confirmed write conflict only. Throw on ambiguous failures. Use a dedicated namespace and the same store and limits on every replica. Local or custom handlers without shared admission control only coordinate requests within one handler.

Schedule `cleanup()` using a private maintenance job. Check failures and run it frequently enough to keep pace with traffic. Expiry blocks reads immediately. Physical removal is asynchronous. Deletion replaces a case with a receipt of actions, times, versions, revisions and pseudonymous identifiers. The default receipt retention is 30 days from closure, configurable from 1 to 365 days. Receipts exclude documents, notes, filenames, tokens and clear-text actor names. They are operational records and do not provide independent tamper evidence.

Use synthetic files until your host provides managed reviewer authentication, TLS, locked-down file processing, access logging and an approved retention policy. This preview has no carrier connection or binding authority.
