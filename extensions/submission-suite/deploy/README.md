# PageSignal submission API on Vercel

The independent preview at [pagesignal-submissions.vercel.app](https://pagesignal-submissions.vercel.app/health) serves the [OpenAPI contract](https://pagesignal-submissions.vercel.app/openapi.json). The existing website, database and stable SDKs have no deployment dependency on this project.

Use fictional property submissions only. A server-side bearer identity can read and write every case in its tenant. Keep that credential in the project's environment. Never paste it into browser code or source control. This preview has a single service identity, no account login and no long-term audit store.

## Run the live check

Use Node 24.14+ from `extensions/submission-suite`. Supply `PAGESIGNAL_TOKEN` through the calling process's secret manager. Set `BASE_URL` to the service origin without `/v1`.

```sh
npm ci --ignore-scripts
npm run build
BASE_URL=https://pagesignal-submissions.vercel.app node deploy/verify.mjs
```

This creates a synthetic case. The check covers the two-sheet XLSX, application PDF, conflicting writes, correction requests, evidence selection, review, export, replacement, and deletion. It expects the public API description to match the checked-in OpenAPI JSON.

## How sessions work

The function uses a dedicated private Vercel Blob store. Each record contains the current parsed documents, history, tenant and fixed expiration time. The service replays the latest revision through the SDK to restore decisions and signoff. The private store is a trust boundary. Only grant the deployment write access.

A version check rejects stale clients. A conditional storage operation also rejects racing writes and deletes. If the API returns a 409 version conflict, fetch the latest state and recheck the evidence. The local server still uses in-process storage unless a host explicitly supplies the hosted handler.

Access expires 15 minutes after creation. An authenticated cron job removes expired records every 15 minutes. Physical deletion may lag expiration. The preview targets 16 concurrent sessions. Capacity checks across separate instances are advisory. Keep encoded requests and responses below Vercel's function size limits.

## Reproduce the deployment

1. Run `npm run verify` and `node deploy/prepare.mjs` from the submission suite. Preparation copies the three core tarballs and the service entry and contract to ignored directories. The lockfile pins their integrity. Regenerate it when the core artifacts intentionally change.
2. Use a separate Node 24 Vercel project with a private Blob store and `BLOB_READ_WRITE_TOKEN`. Configure production-only `PAGESIGNAL_TOKEN`, `PAGESIGNAL_TENANT`, `PAGESIGNAL_ACTOR`, and a different `CRON_SECRET`. The latter protects `/internal/expire`.
3. Deploy `api/`, `service/`, `vendor/`, `session.mjs`, `blob.mjs`, the deployment package manifest and lockfile, and `vercel.json` from this directory. Include the generated service and vendor files. Exclude all fixtures, tests, local credentials, and installed dependencies.
4. Check `/health` and run the live check. Rotate credentials in the dedicated project and redeploy to change access.
