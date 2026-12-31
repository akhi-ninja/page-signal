# PageSignal 2.1 submission SDKs and REST API

Use these preview packages to import commercial property submissions, compare values across documents, resolve discrepancies and export a reviewed record. All ten packages are ES modules with TypeScript declarations. Use fictional documents only.

## Install from npm

Use Node.js 24.14 or later. **Specify the version or the `@preview` tag on every submission package.** An untagged install currently selects the empty `0.0.0-stage` placeholder. For example, `npm install @pagesignal/submission@preview` installs the current preview. Install the REST server at `2.1.0-preview.2` and the client and remaining eight packages at `2.1.0-preview.1`. The [release notes](https://www.pagesignal.studio/releases#submission-sdks) cover the server limits, durable storage and audit retention.

### Import and review a sample

In your application, install the document, statement of values (SOV) and review libraries.

```sh
npm install --save-exact @pagesignal/submission@2.1.0-preview.1 @pagesignal/sov@2.1.0-preview.1 @pagesignal/review@2.1.0-preview.1
```

Save this example as `review.mjs` and run `node review.mjs`. The sample has three locations, a provisional total of $4,650,000 (reported in cents) and two unresolved discrepancies.

```js
import { exampleFiles, importDocuments } from '@pagesignal/submission';
import { ReviewSession } from '@pagesignal/review';

const documents = await importDocuments(exampleFiles());
const session = new ReviewSession(documents);
const { result, pending } = session.snapshot();
console.log(result.count, result.total, pending.length); // 3 465000000 2
```

### Add an integration

Choose the command for your application. npm installs each package's dependencies automatically. Add any packages you import directly, including the review libraries above if you create your own `ReviewSession`.

```sh
# Standalone REST server and typed client
npm install --save-exact @pagesignal/submission-api@2.1.0-preview.2 @pagesignal/submission-client@2.1.0-preview.1

# LangGraph workflow with the matching runtime for importing MemorySaver
npm install --save-exact @pagesignal/submission-langgraph@2.1.0-preview.1 @langchain/langgraph@1.7.5

# Plain browser UI or the shared stylesheet for framework components
npm install --save-exact @pagesignal/submission-ui@2.1.0-preview.1

# Choose one adapter for React 18 or 19, Angular 21 or Vue >=3.3 <4
npm install --save-exact @pagesignal/submission-react@2.1.0-preview.1
npm install --save-exact @pagesignal/submission-angular@2.1.0-preview.1
npm install --save-exact @pagesignal/submission-vue@2.1.0-preview.1
```

For a local API, set the three server environment variables in the [REST guide](packages/api/README.md#start-locally) and run `node node_modules/@pagesignal/submission-api/start.mjs` from your application. The default health endpoint is `http://127.0.0.1:8787/health`. Keep the bearer token on the server.

## Repository and npm differences

The [source updates](https://github.com/akhi-ninja/page-signal/pull/163) add draft preservation, export listener checks in Vue and Angular, and an optional host-supplied `withThreadLock` callback for LangGraph. These changes require a source build. With the published `2.1.0-preview.1` packages, bind an export handler, save draft reasons before switching findings and serialize writes to shared review threads in the host.

## Try the repository examples over HTTP or LangGraph

From the repository root, use Node.js 24.14+ and npm 11.

```sh
cd extensions/submission-suite
npm ci --ignore-scripts
npm run verify
node examples/review.mjs rest
node examples/review.mjs langgraph
```

The [interactive example](examples/review.mjs) uses the [portal sample](../../docs/submission-review.md) with three locations, $4,650,000 in total insured value and conflicts over the effective date and one property address. Inspect the page and cell evidence, choose a source for each discrepancy and record your reason. Type `REVIEWED` to approve and print JSON. Press Enter at a source prompt to exit without approval.

REST mode starts a temporary loopback service with a random token. LangGraph mode pauses at review and signoff using an in-memory checkpointer. Both use the same review rules. Neither requires a provider key or sends documents to an AI service.

## Choose the packages you need

| Package | Use |
| --- | --- |
| [@pagesignal/sov](packages/sov) | Parse values-only Excel and CSV schedules with sheet, row, cell and raw amounts. |
| [@pagesignal/submission](packages/submission) | Import multiple files, match fields across sources and identify conflicts. |
| [@pagesignal/review](packages/review) | Select evidence, request a correction, reopen, replace, approve and export. |
| [@pagesignal/submission-api](packages/api) | Run the standalone Node REST service with its [OpenAPI 3.1 contract](packages/api/openapi.json). |
| [@pagesignal/submission-client](packages/client) | Call the nine authenticated operations using fetch and typed responses. |
| [@pagesignal/submission-langgraph](packages/langgraph) | Interrupt a LangGraph workflow for review, then resume with a versioned command. |
| [@pagesignal/submission-ui](packages/ui) | Mount the shared browser review component with optional scoped CSS. |
| [@pagesignal/submission-react](packages/react) | Embed `SubmissionReview` in React 18 or 19. |
| [@pagesignal/submission-angular](packages/angular) | Embed standalone `SubmissionReviewComponent` in Angular 21. |
| [@pagesignal/submission-vue](packages/vue) | Embed `SubmissionReview` in Vue 3.3+. |

The components use a local `ReviewSession`. The host selects the files, supplies reviewer identity and handles the exported JSON. For server-authoritative review use the REST client or the LangGraph workflow on your server and authorize each operation. Keep service credentials out of browser bundles.

## Build and install locally

This workspace has its own lockfile and build. It stays outside the root package list and release jobs. The build bundles the pure intake, spreadsheet, comparison and review code from `web/insurance/submission`. Packed modules run without the portal or its HTTP server. The browser host supplies a configured PDF reader. The Node entry uses local PDF.js and a scoped XML parser.

`npm run verify` builds the SDKs and Angular library, checks strict TypeScript consumers, runs the suite and packs all ten modules. The packaging check installs the tarballs in a temporary project outside the repository and reruns consumer checks. For a quicker iteration run `npm run build` followed by `npm test`.

To try the three core libraries in another application, supply their local tarballs in the same install. Set `SUITE` to the absolute path of this directory first.

```sh
npm install "$SUITE/artifacts/pagesignal-sov-2.1.0-preview.1.tgz" \
  "$SUITE/artifacts/pagesignal-submission-2.1.0-preview.1.tgz" \
  "$SUITE/artifacts/pagesignal-review-2.1.0-preview.1.tgz"
```

For an embed, add the UI and desired framework tarballs to that install, along with the host framework. For a Node service, add the API, client or workflow tarball as needed. The [hosted preview](deploy/README.md) has a separate deployment process.

## Review boundaries

- Use 1–10 distinct, labelled TXT or text PDF files and values-only XLSX or CSV schedules, up to 5 MiB each. The preview handles up to 10 pages per text document and 1,000 property rows. Image-only scans need OCR upstream. Formulas and macro-enabled workbooks are rejected.
- USD amounts are integer cents. The calculated total remains provisional through review. Correction requests are recorded locally. An unresolved finding blocks signoff. New evidence resets approval. Stale edits fail so the user can check the new values first.
- The local REST server keeps sessions in memory for 15 minutes by default. Restarting it clears them. The hosted preview stores sessions in a private Blob store with a 15-minute access window. The host manages access and retention for LangGraph checkpoints. The [durable server adapter](packages/api/README.md) adds tenant quotas, worker limits and retained audit receipts. Real submissions still require managed identity, TLS, isolated processing and operator approval of retention and recovery controls. The packages do not bind coverage or contact carriers.
