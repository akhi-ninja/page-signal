# @pagesignal/submission-api

A standalone Node.js 24.14+ REST service for reviewing fictional commercial property submissions. It uses the SOV, submission and review SDKs and has no hosted account or database dependencies. It does not register routes on the existing PageSignal server.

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
  maxSessions: 16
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

## Preview boundaries

- One process, four concurrent requests, up to 16 sessions by default and 256 history entries per session. The server reserves one entry per unresolved finding and one for approval. The initial upload uses one entry, leaving room for at most 254 open findings. An upload or edit that would exceed this budget returns `409 HISTORY_LIMIT` without modifying the existing case. Each session expires 15 minutes after creation by default. Restarting the process discards all sessions. Capacity exhaustion returns 503.
- Up to 10 files of 5 MiB each. The encoded JSON request limit is 16 MiB for submission uploads, 8 MiB for SOV and 32 KiB for review operations.
- Use labelled text PDFs or TXT and values-only XLSX or CSV schedules. Review supports up to 1,000 locations. Scans need a text layer. Unsupported data returns 422 and leaves the previous revision intact.
- Use synthetic files on loopback. Before serving real users, provide TLS, managed authentication, upload isolation, rate controls, persistent tenant storage and retention policies. This preview has no carrier connection, binding authority or durable audit trail.
