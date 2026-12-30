import { parseCents } from '@pagesignal/sov';
import { importDocuments as parse, parseDocument, reconcile as match, maxFiles, labels } from './dist/engine.mjs';
export { parseDocument, template, maxFiles, exampleFiles, labels, money } from './dist/engine.mjs';
export { createPdfReader } from './pdf.mjs';

function check(ok, reason) {
  if (!ok) throw new TypeError(reason);
}
function checkNames(files) {
  check(Array.isArray(files) && files.length <= maxFiles, 'Provide up to 10 files.');
  const names = new Set();
  for (const file of files) {
    const name = file?.name;
    check(typeof name === 'string' && name.trim() && name.length <= 255 && !/[\x00-\x1f\x7f]/.test(name),
      'Provide a valid filename.');
    const key = name.trim().toLowerCase();
    check(!names.has(key), 'Duplicate file name.');
    names.add(key);
  }
}

// Only accept canonical intake records. Network adapters must derive these from
// files themselves, never accept client-supplied findings or reviewed values.
export function validateDocuments(documents) {
  checkNames(documents);
  let rows = 0;
  for (const doc of documents) {
    check(typeof doc.type === 'string' && doc.type.trim(), 'Missing document type.');
    if (Array.isArray(doc.rows)) {
      check(doc.type === 'Statement of values' && doc.fields === undefined && doc.rows.length && (rows += doc.rows.length) <= 1000,
        'Provide 1–1,000 property rows across the submission.');
      for (const r of doc.rows) {
        check(Number.isSafeInteger(r.row) && r.row >= 1 && r.row <= 1048576 &&
          typeof r.sheet === 'string' && r.sheet.trim() &&
          typeof r.location === 'string' && typeof r.address === 'string', 'Invalid property reference.');
        for (const key of ['address', 'location', 'building', 'contents', 'bi', 'total']) {
          check(typeof r.raw?.[key] === 'string' && (r.columns?.[key] === null ||
            (typeof r.columns?.[key] === 'string' && /^[A-Z]{1,3}$/.test(r.columns[key]))), 'Invalid cell reference.');
          const raw = r.raw[key].trim();
          check(!raw || r.columns[key] !== null, 'Missing cell reference.');
          if (key === 'address' || key === 'location') {
            check(r[key] === raw, 'Property reference does not match cell evidence.');
          } else {
            check(r[key] === null || (Number.isSafeInteger(r[key]) && r[key] >= 0), 'Expected nonnegative integer cents.');
            check(r[key] === (raw ? parseCents(raw) : null), 'Amount does not match cell evidence.');
          }
        }
      }
    } else {
      check(doc.rows === undefined && Array.isArray(doc.fields) && doc.fields.length <= 2000 &&
        Number.isInteger(doc.pageCount) && doc.pageCount >= 1 && doc.pageCount <= 10, 'Invalid text document.');
      for (const f of doc.fields) {
        check(typeof f.key === 'string' && Object.hasOwn(labels, f.key) && Number.isInteger(f.page) &&
          f.page > 0 && f.page <= doc.pageCount && typeof f.value === 'string' && f.value.trim() &&
          typeof f.evidence === 'string' && f.evidence.trim() &&
          (f.location === undefined || typeof f.location === 'string'), 'Invalid field evidence.');
        const lines = f.location === undefined ? [f.evidence] : ['Location ID: ' + f.location, f.evidence];
        const [field] = parseDocument([lines]).fields;
        check(field?.key === f.key && field.value === f.value && field.location === f.location,
          'Field does not match page evidence.');
      }
    }
  }
}

export async function importDocuments(files, pdfReader) {
  checkNames(files);
  const docs = await parse(files, pdfReader);
  validateDocuments(docs);
  return docs;
}

export function reconcile(documents, decisions) {
  validateDocuments(documents);
  return match(documents, decisions);
}
