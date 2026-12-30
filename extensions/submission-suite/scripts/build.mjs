import { build } from 'esbuild';
import { copyFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';

// The portal's pure engines are the single source of truth. Replace their relative
// dependencies at bundle time so the published artifacts never import the web app.
const portal = resolve('../../web/insurance/submission');
async function bundle(output, contents, aliases = {}, inject = []) {
  await build({
    stdin: { contents, resolveDir: portal, sourcefile: 'entry.mjs' },
    bundle: true, platform: 'neutral', format: 'esm', target: 'es2022',
    packages: 'external', legalComments: 'none', inject,
    outfile: 'packages/' + output + '.mjs',
    plugins: [{
      name: 'workspace-boundaries',
      setup(builder) {
        builder.onResolve({ filter: /^\.\.?\// }, args => {
          const path = aliases[args.path];
          if (args.resolveDir === portal && path) return { path, external: true };
        });
      }
    }]
  });
}

for (const name of await readdir('packages')) {
  await copyFile('../../LICENSE', 'packages/' + name + '/LICENSE');
}
const sov = [
  "export { parseCents, parseSov } from './sov.mjs';",
  "export { readSpreadsheet } from './spreadsheet.mjs';"
].join('\n');
await bundle('sov/dist/browser', sov);
await bundle('sov/dist/node', sov, {}, [resolve('scripts/node-xml.mjs')]);
await bundle('submission/dist/engine', [
  "export { parseDocument } from './intake.mjs';",
  "export { importDocuments, template, maxFiles, exampleFiles } from './files.mjs';",
  "export { labels, money, reconcile } from './reconcile.mjs';"
].join('\n'), {
  './sov.mjs': '@pagesignal/sov',
  './spreadsheet.mjs': '@pagesignal/sov',
  '../pdf-reader.mjs': '../pdf.mjs'
});
await bundle('review/dist/engine', "export { Submission } from './review.mjs';", {
  './files.mjs': '@pagesignal/submission', './reconcile.mjs': '@pagesignal/submission'
});
