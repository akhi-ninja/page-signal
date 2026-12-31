import { parentPort, workerData } from 'node:worker_threads';
import { readSov } from '@pagesignal/sov/node';
import { importDocuments } from '@pagesignal/submission/node';

const { kind, files } = workerData;
try {
  const result = kind === 'sov'
    ? await readSov(files[0].bytes, files[0].name)
    : await importDocuments(files.map(({ bytes, name }) => new File([bytes], name)));
  // Bound expanded workbook/text evidence before cloning it into the host.
  if (Buffer.byteLength(JSON.stringify(result)) > 4 * 1024 * 1024) {
    parentPort.postMessage({ error: 'TOO_LARGE' });
  } else {
    parentPort.postMessage({ result });
  }
} catch {
  // Never send filenames, input values, parser messages or stacks to callers.
  parentPort.postMessage({ error: 'INVALID_DOCUMENT' });
}
