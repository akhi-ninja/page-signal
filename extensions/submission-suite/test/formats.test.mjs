import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { readSov } from '@pagesignal/sov';
import { importDocuments } from '@pagesignal/submission';
import { ReviewSession } from '@pagesignal/review';

// Synthetic two-page ReportLab PDF and two-sheet openpyxl workbook.
const fixture = async name => new File([await readFile(new URL('./fixtures/' + name, import.meta.url))], name);

test('Node entry points join PDF pages to workbook cells without installing browser globals', async () => {
  const before = globalThis.DOMParser;
  const files = await Promise.all(['application.pdf', 'values.xlsx'].map(fixture));
  const rows = await readSov(new Uint8Array(await files[1].arrayBuffer()), files[1].name);
  assert.deepEqual(rows.map(row => row.sheet), ['Fictional A', 'Fictional B']);
  const docs = await importDocuments(files);
  assert.deepEqual(docs[1].rows, rows);
  assert.equal(docs[0].pageCount, 2);
  const session = new ReviewSession(docs);
  session.approve('Test reviewer', 1);
  const reviewed = session.exportReviewed();
  assert.equal(reviewed.total, 220000010);
  const building = reviewed.locations[0].fields.building;
  assert.equal(building.value, 120000010);
  assert.equal(building.sources[0].cell, 'C2');
  assert.equal(building.sources[1].page, 2);
  assert.equal(globalThis.DOMParser, before);
});

test('browser builds use the browser parsers and leave PDF worker configuration to the host', async () => {
  const { metafile } = await build({
    stdin: { resolveDir: process.cwd(), contents: [
      "export * from '@pagesignal/sov';", "export * from '@pagesignal/submission';",
      "export * from '@pagesignal/review';", "export * from '@pagesignal/submission-client';",
      "export * from '@pagesignal/submission-ui';", "import '@pagesignal/submission-ui/style.css';"
    ].join('\n') },
    bundle: true, format: 'esm', platform: 'browser', write: false, outdir: 'out', metafile: true
  });
  const inputs = Object.keys(metafile.inputs).join('\n');
  assert.match(inputs, /sov\/dist\/browser.mjs/);
  assert.doesNotMatch(inputs, /xmldom|pdfjs-dist|langgraph|\/node\.mjs/);
});
