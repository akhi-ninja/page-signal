import { Worker } from 'node:worker_threads';

// One short-lived isolate per upload. Share the cap across all handlers in
// this process and do not queue requests that would keep uploaded bytes alive.
let active = 0;
const failures = {
  CAPACITY: [503, 'All document parsers are busy. Retry shortly.'],
  PARSER_UNAVAILABLE: [503, 'Document parsing is unavailable. Retry shortly.'],
  PARSER_LIMIT: [422, 'Parsing exceeded the time or memory limit. Try a smaller document.'],
  TOO_LARGE: [413, 'Parsed evidence exceeds 4 MiB. Try a smaller submission.'],
  INVALID_DOCUMENT: [422, 'Check the file format, text layer, schedule headers and values.']
};

export class ParserFailure extends Error {
  constructor(code) {
    const [status, message] = failures[code];
    super(message);
    this.code = code;
    this.status = status;
  }
}

export async function parseUpload(kind, files, signal, timeoutMs = 10_000) {
  signal.throwIfAborted();
  if (active >= 2) throw new ParserFailure('CAPACITY');
  active++;
  let worker, timer, abort;
  try {
    // Each Uint8Array owns its backing buffer. Never transfer Node's Buffer pool.
    worker = new Worker(new URL('./parse-worker.mjs', import.meta.url), {
      workerData: { kind, files },
      transferList: files.map(file => file.bytes.buffer),
      env: {}, execArgv: [], stdout: true, stderr: true,
      resourceLimits: { maxOldGenerationSizeMb: 128, maxYoungGenerationSizeMb: 16, stackSizeMb: 4 }
    });
    // Parser warnings may include raw input. Do not pipe them to the host.
    worker.stdout.resume();
    worker.stderr.resume();
    return await new Promise((resolve, reject) => {
      const fail = code => reject(new ParserFailure(code));
      abort = () => reject(signal.reason);
      signal.addEventListener('abort', abort, { once: true });
      timer = setTimeout(() => fail('PARSER_LIMIT'), timeoutMs);
      worker.once('error', error => fail(error.code === 'ERR_WORKER_OUT_OF_MEMORY' ? 'PARSER_LIMIT' : 'PARSER_UNAVAILABLE'));
      worker.once('exit', () => fail('PARSER_UNAVAILABLE'));
      worker.once('message', message => {
        if (message?.error === 'TOO_LARGE') return fail('TOO_LARGE');
        if (!Array.isArray(message?.result)) return fail('INVALID_DOCUMENT');
        resolve(message.result);
      });
    });
  } catch (error) {
    if (error instanceof ParserFailure || signal.aborted) throw error;
    throw new ParserFailure('PARSER_UNAVAILABLE');
  } finally {
    clearTimeout(timer);
    if (abort) signal.removeEventListener('abort', abort);
    // Retain the capacity slot until the thread has actually stopped.
    try { await worker?.terminate(); }
    finally { active--; }
  }
}
