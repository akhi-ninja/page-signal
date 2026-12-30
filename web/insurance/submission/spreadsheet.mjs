// A local, values-only reader for ordinary OOXML schedules and UTF-8 CSV.
// No formula evaluation, external link resolution or style-based conversions.
const MiB = 1024 * 1024;
const decoder = new TextDecoder('utf-8', { fatal: true });

function decode(bytes) {
  try {
    return decoder.decode(bytes);
  } catch {
    throw new Error('Unsupported encoding. Save as .xlsx or UTF-8 CSV.');
  }
}

function check(ok, message = 'Invalid or unsupported Excel workbook. Save a fresh .xlsx or UTF-8 CSV.') {
  if (!ok) throw new Error(message);
}

function formula(sheet, position) {
  throw new Error(`Formula in ${sheet} at ${position}. Paste values only and import again.`);
}

function csv(text, add) {
  check(!text.includes('\0'), 'Choose a UTF-8 CSV.');
  let row = 1, cells = [], value = '', quoted = false, closed = false;
  // Append a record separator so the last record uses the same validation.
  text += '\n';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') value += c;
      else if (text[i + 1] === '"') { value += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (c === ',' || c === '\r' || c === '\n') {
      if (value.trimStart().startsWith('=')) formula('CSV', `row ${row}`);
      cells.push(value);
      check(cells.length <= 128, 'Maximum 128 columns.');
      value = '';
      closed = false;
      if (c !== ',') {
        add(row++, cells);
        cells = [];
        if (c === '\r' && text[i + 1] === '\n') i++;
      }
    } else {
      check(!closed && (c !== '"' || !value), `Invalid CSV quoting at row ${row}.`);
      if (c === '"') quoted = true;
      else value += c;
    }
    check(value.length <= 4096, 'Maximum 4,096 characters per cell.');
  }
  check(!quoted, `Unclosed CSV quote at row ${row}.`);
}

const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
  return n;
});

// Index the ZIP, then decompress only the XML parts we actually read.
function archive(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const u16 = i => view.getUint16(i, true);
  const u32 = i => view.getUint32(i, true);
  let end = bytes.length - 22;
  const first = Math.max(0, end - 65535);
  while (end >= first && (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== bytes.length)) end--;
  check(end >= first, 'Choose an unencrypted .xlsx workbook or UTF-8 CSV.');
  const count = u16(end + 10);
  const directory = u32(end + 16);
  let cursor = directory, total = 0;
  check(!u32(end + 4) && u16(end + 8) === count && cursor + u32(end + 12) === end);
  check(count <= 400, 'Maximum 400 workbook parts.');
  const entries = new Map();
  for (let i = 0; i < count; i++) {
    check(cursor + 46 <= end && u32(cursor) === 0x02014b50);
    const flags = u16(cursor + 8), method = u16(cursor + 10), crc = u32(cursor + 16);
    const packed = u32(cursor + 20), size = u32(cursor + 24), length = u16(cursor + 28);
    const offset = u32(cursor + 42);
    check((flags & ~0x80e) === 0 && (method === 0 || method === 8), 'Encrypted or unsupported ZIP format.');
    check(cursor + 46 + length <= end && length <= 1024 && offset + 30 <= directory);
    const name = decode(bytes.subarray(cursor + 46, cursor + 46 + length));
    check(name && !entries.has(name) && !/(^|\/)\.\.?(\/|$)|[\\\0]|^\//.test(name));
    check(!/vbaProject|macrosheets/i.test(name), 'Macro-enabled workbooks are unsupported.');
    check(u32(offset) === 0x04034b50 && u16(offset + 6) === flags && u16(offset + 8) === method);
    const start = offset + 30 + length + u16(offset + 28);
    check(start + packed <= directory && u16(offset + 26) === length);
    if (!(flags & 8)) { // No trailing data descriptor, so sizes must match.
      check(u32(offset + 14) === crc && u32(offset + 18) === packed && u32(offset + 22) === size);
    }
    check(decode(bytes.subarray(offset + 30, offset + 30 + length)) === name);
    total += size;
    check(total <= 24 * MiB, 'Workbook exceeds 24 MiB expanded.');
    entries.set(name, { method, size, crc, data: bytes.subarray(start, start + packed) });
    cursor += 46 + length + u16(cursor + 30) + u16(cursor + 32);
  }
  check(cursor === end);

  return async function xml(path, root) {
    const entry = entries.get(path);
    check(entry);
    entries.delete(path); // Reject duplicate sheet targets and bound total decompression.
    const { method, size, data, crc } = entry;
    check(size <= 4 * MiB, 'Workbook XML part exceeds 4 MiB.');
    let raw = data;
    if (method === 8) {
      raw = new Uint8Array(size);
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      let used = 0;
      const reader = stream.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          check(used + value.length <= size);
          raw.set(value, used);
          used += value.length;
        }
      } finally {
        await reader.cancel().catch(() => {});
      }
      check(used === size);
    }
    check(raw.length === size);
    let sum = -1;
    for (const byte of raw) sum = crcTable[(sum ^ byte) & 255] ^ (sum >>> 8);
    check((~sum >>> 0) === crc, 'Damaged workbook part.');
    const source = decode(raw);
    check(!/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(source), 'Unsupported XML declaration.');
    let tags = 0;
    for (const c of source) if (c === '<') check(++tags <= 450000, 'Workbook XML part is too complex.');
    const doc = new DOMParser().parseFromString(source, 'application/xml');
    check(doc.documentElement.localName === root && doc.getElementsByTagNameNS('*', 'parsererror').length === 0);
    return doc.documentElement;
  };
}

function children(node, tag) {
  const matches = [];
  for (let c = node.firstChild; c; c = c.nextSibling) {
    if (c.nodeType === 1 && c.localName === tag) matches.push(c);
  }
  return matches;
}
const child = (node, tag) => children(node, tag)[0];

function literal(node) {
  if (!node) return '';
  // Only display text, never the phonetic guides in rPh.
  return child(node, 't')?.textContent ?? children(node, 'r').map(r => child(r, 't')?.textContent ?? '').join('');
}

function cellText(cell, strings, name, position) {
  if (child(cell, 'f')) formula(name, position);
  const value = child(cell, 'v')?.textContent ?? '';
  switch (cell.getAttribute('t')) {
    case 'inlineStr': return literal(child(cell, 'is'));
    case 's':
      check(/^\d+$/.test(value) && Number(value) < strings.length);
      return strings[Number(value)];
    case 'e': throw new Error(`Excel error in ${name} at ${position}. Fix the cell and import again.`);
    case 'b': return value === '1' ? 'TRUE' : value === '0' ? 'FALSE' : value;
    case null: case 'n': case 'd': case 'str': return value;
    default: throw new Error(`Unsupported cell in ${name} at ${position}.`);
  }
}

function worksheet(root, strings, name, add) {
  const [data, duplicate] = children(root, 'sheetData');
  check(data && !duplicate);
  let row = 0;
  for (const record of children(data, 'row')) {
    const number = Number(record.getAttribute('r') ?? row + 1);
    check(Number.isInteger(number) && number > row && number <= 1048576);
    row = number;
    const cells = [];
    for (const cell of children(record, 'c')) {
      const ref = cell.getAttribute('r');
      if (ref !== null) {
        const match = /^([A-Z]{1,3})(\d+)$/.exec(ref);
        check(match && Number(match[2]) === row);
        let column = 0;
        for (const letter of match[1]) column = 26 * column + letter.charCodeAt(0) - 64;
        check(column > cells.length && column <= 128, 'Invalid or repeated column. Maximum 128 columns.');
        while (cells.length < column - 1) cells.push('');
      }
      check(cells.length < 128, 'Maximum 128 columns.');
      cells.push(cellText(cell, strings, name, ref ?? `row ${row}`));
    }
    add(row, cells);
  }
}

async function workbook(bytes, openSheet) {
  const xml = archive(bytes);
  const types = await xml('[Content_Types].xml', 'Types');
  for (let t = types.firstChild; t; t = t.nextSibling) {
    if (t.nodeType !== 1) continue;
    check(!/macroEnabled|vbaProject/i.test(t.getAttribute('ContentType')), 'Macro-enabled workbooks are unsupported.');
  }
  const book = await xml('xl/workbook.xml', 'workbook');
  const rels = await xml('xl/_rels/workbook.xml.rels', 'Relationships');
  const paths = new Map();
  let strings;
  for (const rel of children(rels, 'Relationship')) {
    const type = rel.getAttribute('Type')?.split('/').pop();
    if (type !== 'worksheet' && type !== 'sharedStrings') continue;
    const target = rel.getAttribute('Target') ?? '';
    const path = target.startsWith('/') ? target.slice(1) : 'xl/' + target;
    check(rel.getAttribute('TargetMode') !== 'External' && /^xl\/[\w/.-]+\.xml$/.test(path));
    if (type === 'sharedStrings') {
      check(!strings);
      const sst = await xml(path, 'sst');
      const items = children(sst, 'si');
      check(items.length <= 100000, 'Too many shared strings.');
      strings = items.map(literal);
    } else {
      const id = rel.getAttribute('Id');
      check(id && !paths.has(id));
      paths.set(id, path);
    }
  }
  const group = child(book, 'sheets');
  check(group);
  const sheets = children(group, 'sheet');
  check(sheets.length <= 20, 'Maximum 20 worksheets.');
  const names = new Set();
  for (const sheet of sheets) {
    const name = sheet.getAttribute('name');
    check(name && name.length <= 31 && !names.has(name.toLowerCase()));
    names.add(name.toLowerCase());
    const id = Array.from(sheet.attributes).find(a => a.localName === 'id')?.value;
    worksheet(await xml(paths.get(id), 'worksheet'), strings ?? [], name, openSheet(name));
  }
}

export async function readSpreadsheet(bytes, filename) {
  check(bytes instanceof Uint8Array && bytes.length && bytes.length <= 5 * MiB,
    'Choose a nonempty spreadsheet up to 5 MiB.');
  const sheets = [];
  let rows = 0, cells = 0, characters = 0;
  function openSheet(name) {
    const sheet = { name, rows: [] };
    return (row, values) => {
      for (const v of values) {
        check(v.length <= 4096, 'Maximum 4,096 characters per cell.');
        characters += v.length;
        check(characters <= 5 * MiB, 'Maximum 5,242,880 characters across all cell values.');
      }
      if (!values.some(v => v.trim())) return;
      cells += values.length;
      check(++rows <= 5000 && cells <= 100000, 'Maximum 5,000 rows and 100,000 cells per file.');
      if (!sheet.rows.length) sheets.push(sheet);
      sheet.rows.push({ row, cells: values });
    };
  }
  if (/\.csv$/i.test(filename)) csv(decode(bytes), openSheet('CSV'));
  else if (/\.xlsx$/i.test(filename)) await workbook(bytes, openSheet);
  else throw new Error('Choose an .xlsx workbook or UTF-8 CSV.');
  check(sheets.length, 'Spreadsheet has no nonempty rows.');
  return sheets;
}
