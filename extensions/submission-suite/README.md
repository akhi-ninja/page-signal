# PageSignal 2.1 submission SDKs and REST API

Use these preview packages to import commercial property submissions, compare values across documents, resolve discrepancies and export a reviewed record. All packages are ESM with TypeScript declarations. Version `2.1.0-preview.1` is for local evaluation with fictional documents.

## Try the same submission over HTTP or LangGraph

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

For an embed, add the UI and desired framework tarballs to that install, along with the host framework. For a Node service, add the API, client or workflow tarball as needed. This workspace has no publish or deployment step.

## Review boundaries

- Use 1–10 distinct, labelled TXT or text PDF files and values-only XLSX or CSV schedules, up to 5 MiB each. The preview handles up to 10 pages per text document and 1,000 property rows. Image-only scans need OCR upstream. Formulas and macro-enabled workbooks are rejected.
- USD amounts are integer cents. The calculated total remains provisional through review. Correction requests are recorded locally. An unresolved finding blocks signoff. New evidence resets approval. Stale edits fail so the user can check the new values first.
- The REST preview stores sessions in one process with a 15-minute lifetime by default. The host manages access and retention for LangGraph checkpoints. Use synthetic data until your environment supplies durable tenant storage, managed identity, TLS, upload isolation, rate limits and an audit policy. The packages do not bind coverage or contact carriers.
