# @pagesignal/submission

Import a packet of 1–10 labelled text PDFs, UTF-8 text files and values-only CSV or XLSX schedules. Preserve page and cell references for discrepancy review. The preview handles property submissions with exact USD cents. It uses rule-based extraction. Document types are suggestions.

```js
import { exampleFiles, importDocuments, reconcile } from '@pagesignal/submission';

const documents = await importDocuments(exampleFiles());
const result = reconcile(documents);
console.log(result.count, result.total, result.findings.length); // 3 465000000 2
```

Use an array of `File` objects with distinct names, each up to 5 MiB. Text documents need selectable text and may contain up to 10 pages. Separate pages in TXT with a form feed. For example, use `Named insured: Example LLC` and `Effective date: 2027-01-01`. Put a `Location ID` line before that location's fields on each page. A location ID ties the values to a schedule row.

In Node 24.14+ the default entry and `@pagesignal/submission/node` load local PDF.js on demand. In a browser configure your own PDF.js worker and pass a reader.

```js
import * as pdfjs from 'pdfjs-dist';
import { createPdfReader, importDocuments } from '@pagesignal/submission';

pdfjs.GlobalWorkerOptions.workerSrc = '/assets/pdf.worker.min.mjs';
const records = await importDocuments(Array.from(fileInput.files), createPdfReader(pdfjs));
```

Serve the worker from the matching installed PDF.js version. An alternative reader must return an array of pages, each an array of text lines. Image-only scans need a text layer first.

`parseDocument(pages)` parses lines directly. `validateDocuments(records)` checks record shape and field consistency. Always re-import original files at a trust boundary. Matching a submitted value to its accompanying text cannot authenticate a document. `reconcile` produces a provisional result, including findings with permitted source indexes. Use `@pagesignal/review` for decisions, approval and export.
