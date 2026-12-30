import { fileURLToPath } from 'node:url';
import { importDocuments as parse, createPdfReader } from './index.mjs';
export * from './index.mjs';

async function localPdf(bytes) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const root = new URL('../../', import.meta.resolve('pdfjs-dist/legacy/build/pdf.mjs'));
  const standardFontDataUrl = fileURLToPath(new URL('standard_fonts/', root));
  return createPdfReader({
    getDocument: options => pdfjs.getDocument({ ...options, standardFontDataUrl })
  })(bytes);
}

export function importDocuments(files, pdfReader = localPdf) {
  return parse(files, pdfReader);
}
