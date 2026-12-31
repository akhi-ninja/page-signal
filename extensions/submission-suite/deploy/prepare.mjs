import { copyFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('.', import.meta.url)));
for (const dir of ['vendor', 'service']) await mkdir(dir, { recursive: true });
for (const name of ['sov', 'submission', 'review']) {
  await copyFile('../artifacts/pagesignal-' + name + '-2.1.0-preview.1.tgz', 'vendor/' + name + '.tgz');
}
for (const file of ['index.mjs', 'limits.mjs', 'durable.mjs', 'session.mjs', 'parser.mjs', 'parse-worker.mjs', 'openapi.json']) await copyFile('../packages/api/' + file, 'service/' + file);
