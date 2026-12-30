import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { crc32, deflateRawSync } from 'node:zlib';
import { JSDOM } from 'jsdom';
import { readSpreadsheet } from '../web/insurance/submission/spreadsheet.mjs';

const { window } = new JSDOM('');
const original = globalThis.DOMParser;
before(() => { globalThis.DOMParser = window.DOMParser; });
after(() => {
  window.close();
  if (original === undefined) delete globalThis.DOMParser;
  else globalThis.DOMParser = original;
});

// Build a small OOXML fixture in memory. Exercise both ZIP storage methods.
function zip(parts) {
  const files = [], directory = [];
  let offset = 0;
  for (const [name, source] of Object.entries(parts)) {
    const raw = Buffer.from(source);
    const method = name.endsWith('.xml') ? 8 : 0;
    const data = method ? deflateRawSync(raw) : raw;
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(method, 8);
    header.writeUInt32LE(crc32(raw), 14);
    header.writeUInt32LE(data.length, 18);
    header.writeUInt32LE(raw.length, 22);
    header.writeUInt16LE(name.length, 26);
    const record = Buffer.alloc(46);
    record.writeUInt32LE(0x02014b50);
    header.copy(record, 6, 4);
    record.writeUInt32LE(offset, 42);
    files.push(header, Buffer.from(name), data);
    directory.push(record, Buffer.from(name));
    offset += header.length + name.length + data.length;
  }
  const index = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(directory.length / 2, 8);
  end.writeUInt16LE(directory.length / 2, 10);
  end.writeUInt32LE(index.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...files, index, end]);
}

const ns = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const sheet = cells => `<worksheet><sheetData><row r="3">${cells}</row></sheetData></worksheet>`;
const parts = {
  '[Content_Types].xml': '<Types/>',
  'xl/workbook.xml': `<workbook xmlns:r="${ns}"><sheets>
    <sheet name="North" r:id="a"/><sheet name="South" r:id="b"/>
    </sheets></workbook>`,
  'xl/_rels/workbook.xml.rels': `<Relationships>
    <Relationship Id="s" Type="${ns}/sharedStrings" Target="sharedStrings.xml"/>
    <Relationship Id="b" Type="${ns}/worksheet" Target="worksheets/sheet1.xml"/>
    <Relationship Id="a" Type="${ns}/worksheet" Target="/xl/worksheets/sheet2.xml"/>
    </Relationships>`,
  'xl/sharedStrings.xml': '<sst><si><r><t>Hill </t></r><r><t>&amp; Co</t></r></si></sst>',
  'xl/worksheets/sheet2.xml': sheet('<c r="B3" t="s"><v>0</v></c><c r="D3"><v>45.10</v></c>'),
  'xl/worksheets/sheet1.xml': sheet('<c r="A3" t="inlineStr"><is><t>009</t></is></c>')
};
const xlsx = overrides => readSpreadsheet(zip({ ...parts, ...overrides }), 'Schedule.xlsx');
const csv = text => readSpreadsheet(Buffer.from(text), 'schedule.CSV');

test('XLSX follows workbook order and preserves rich text, exact values, row and sparse positions', async () => {
  assert.deepEqual(await xlsx(), [
    { name: 'North', rows: [{ row: 3, cells: ['', 'Hill & Co', '', '45.10'] }] },
    { name: 'South', rows: [{ row: 3, cells: ['009'] }] }
  ]);
});

test('cached formula values, errors and ambiguous source coordinates block the entire import', async () => {
  const read = cells => xlsx({ 'xl/worksheets/sheet1.xml': sheet(cells) });
  await assert.rejects(read('<c r="A3"><f>1+2</f><v>3</v></c>'), /Formula in South at A3/);
  await assert.rejects(read('<c r="A3" t="e"><v>#REF!</v></c>'), /Excel error/);
  await assert.rejects(read('<c r="B3"/><c r="B3"/>'), /repeated column/);
  await assert.rejects(read('<c r="A1"/>'), /Invalid/);
  await assert.rejects(read('<c r="XFD3"/>'), /128 columns/);
});

test('invalid workbook containers, macros, unsafe XML and excessive sizes fail closed', async () => {
  await assert.rejects(readSpreadsheet(Buffer.from('junk'), 'sample.xlsx'), /unencrypted/);
  await assert.rejects(readSpreadsheet(zip(parts), 'sample.xlsm'), /Choose/);
  await assert.rejects(xlsx({ 'xl/vbaProject.bin': 'no' }), /Macro/);
  await assert.rejects(xlsx({ 'xl/workbook.xml': '<!DOCTYPE foo><workbook/>' }), /XML/);
  await assert.rejects(xlsx({
    'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Type="worksheet" Target="https://invalid.test/sheet.xml" TargetMode="External"/></Relationships>'
  }), /Invalid/);
  await assert.rejects(xlsx({ '../part': 'bad' }), /Invalid/);
  await assert.rejects(xlsx({ 'xl/workbook.xml': ' '.repeat(4 * 1024 * 1024 + 1) }), /4 MiB/);
  const bytes = zip(parts);
  // Both headers lie about the expanded size of the first compressed part.
  bytes.writeUInt32LE(1, 22);
  bytes.writeUInt32LE(1, bytes.readUInt32LE(bytes.length - 6) + 24);
  await assert.rejects(readSpreadsheet(bytes, 'test.xlsx'), /Invalid/);
});

test('ZIP encryption flags and CRC mismatches on accessed parts stop processing', async () => {
  const bytes = zip(parts);
  const central = bytes.readUInt32LE(bytes.length - 6);
  bytes.writeUInt16LE(1, central + 8);
  await assert.rejects(readSpreadsheet(bytes, 'test.xlsx'), /Encrypted/);
  bytes.writeUInt16LE(0, central + 8);
  bytes.writeUInt32LE(0, 14);
  bytes.writeUInt32LE(0, central + 16);
  await assert.rejects(readSpreadsheet(bytes, 'test.xlsx'), /Damaged/);
});

test('CSV handles BOM, quoted commas, escaped quotes, multiline fields and blank rows', async () => {
  assert.deepEqual(await csv('\uFEFFLocation,Address,TIV\r\n\r\n001,"A, ""B""\nC","$2,000"'), [
    { name: 'CSV', rows: [
      { row: 1, cells: ['Location', 'Address', 'TIV'] },
      { row: 3, cells: ['001', 'A, "B"\nC', '$2,000'] }
    ] }
  ]);
});

test('CSV rejects incomplete, malformed, formula-like and oversized data', async () => {
  await assert.rejects(readSpreadsheet(Uint8Array.of(255), 'input.csv'), /encoding/);
  await assert.rejects(csv('   ,\n'), /nonempty/);
  await assert.rejects(csv('a,"b'), /Unclosed/);
  await assert.rejects(csv('a,"b"c'), /quoting/);
  await assert.rejects(csv('a, =2+3'), /Formula/);
  await assert.rejects(csv('x'.repeat(4097)), /4,096/);
  await assert.rejects(csv('x\n'.repeat(5001)), /5,000/);
});
