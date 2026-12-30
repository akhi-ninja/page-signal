import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCents, parseSov} from '../web/insurance/submission/sov.mjs';

const sheet = (name, ...records) => ({name, rows: records.map((cells, i) => ({row: i + 1, cells}))});
const schedule = (...records) => parseSov([sheet('East', ...records)]);
const header = ['Location ID', 'Address', 'Building Value', 'Contents Value', 'Business Income', 'Total Insured Value'];

test('keeps source coordinates and original strings across worksheets without merging locations', () => {
  const source = [
    sheet('East', ['2027 statement of values'], ['Applicant', 'Example LLC'], header,
      [' 001 ', ' 1 Main St ', '$1,200,000.75', '10', '0', '1,200,010.75']),
    sheet('Empty'),
    {name: 'West', rows: [
      {row: 5, cells: ['Total Insurable Value (TIV)', 'Loc. #', 'Property Address', 'B.I.', 'BPP', 'Bldg Value (USD)']},
      {row: 9, cells: ['1,001', '001', 'Unit 2', '', '1', '1,000']}
    ]}
  ];
  const [east, west] = parseSov(source);
  assert.deepEqual(east, {
    sheet: 'East', row: 4, location: '001', address: '1 Main St',
    building: 120000075, contents: 1000, bi: 0, total: 120001075,
    columns: {location: 'A', address: 'B', building: 'C', contents: 'D', bi: 'E', total: 'F'},
    raw: {location: ' 001 ', address: ' 1 Main St ', building: '$1,200,000.75', contents: '10', bi: '0', total: '1,200,010.75'}
  });
  assert.deepEqual(west, {
    sheet: 'West', row: 9, location: '001', address: 'Unit 2',
    building: 100000, contents: 100, bi: null, total: 100100,
    columns: {location: 'B', address: 'C', building: 'F', contents: 'E', bi: 'D', total: 'A'},
    raw: {location: '001', address: 'Unit 2', building: '1,000', contents: '1', bi: '', total: '1,001'}
  });
});

test('preserves incomplete rows and explicit discrepancies for review, including zero versus null', () => {
  const rows = schedule(header, ['1', '', '123', '0', '', '0.10'], ['  '], ['', '2 Main St'], ['3', '3 Main St', '10', '20', '30']);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].address, '');
  assert.equal(rows[0].contents, 0);
  assert.equal(rows[0].bi, null);
  assert.equal(rows[0].total, 10);
  assert.equal(rows[1].location, '');
  assert.equal(rows[1].building, null);
  assert.equal(rows[2].total, null);
  assert.equal(rows[2].row, 5);
});

test('handles extra columns, multi-letter references and absent columns', () => {
  const pad = Array(25).fill('');
  const [result] = schedule(['Year Built', ...pad, 'Risk Address', 'TIV ($)'], ['1993', ...pad, '1 Main St', '0.29']);
  assert.equal(result.columns.address, 'AA');
  assert.equal(result.columns.total, 'AB');
  assert.equal(result.columns.location, null);
  assert.equal(result.raw.location, '');
  assert.equal(result.total, 29);
  assert.equal(result.building, null);
});

test('reads exact cents, rejecting malformed, unsafe, negative, fractional-cent and formula amounts', () => {
  assert.equal(parseCents(' $ 1,200.09 '), 120009);
  assert.equal(parseCents('USD 0.5'), 50);
  assert.equal(parseCents('.05'), 5);
  assert.equal(parseCents('90,071,992,547,409.91'), Number.MAX_SAFE_INTEGER);
  for (const invalid of ['90,071,992,547,409.92', '0.012', '0.000', '1,23', '2.300,00', '$-3', '(4)', 'NA',
    '€200', '1e6', 'NaN', '-', ' ', '=A1+B1', null, 4]) {
    assert.throws(() => parseCents(invalid));
  }
  assert.throws(() => schedule(header, ['A', '1 Main St', '1.001']), /East!C2 \(building\)/);
});

test('rejects ambiguous headers, summary rows, shifted cells and unmapped data', () => {
  assert.throws(() => schedule([...header, 'BPP']), /duplicate contents/);
  assert.throws(() => schedule(header, ['A', '1 Main St'], header), /one schedule header/);
  assert.throws(() => schedule(header, ['Grand total:', '', '2']), /summary/);
  assert.throws(() => schedule(['Address', 'TIV'], ['1 Main St', '1', '234']), /alignment/);
  assert.throws(() => schedule(['Unit', 'Address', 'TIV'], ['Store 3']), /no values/);
  assert.throws(() => schedule(['Location ID', 'Coverage limit'], ['A', '100'], header), /expected Location/);
  assert.throws(() => schedule(['Address', 'Building Number', 'County']), /expected Location/);
});

test('fails the whole import for an invalid sheet or missing locations', () => {
  const valid = sheet('East', header, ['1', '1 Main St']);
  assert.throws(() => parseSov([valid, sheet('Other', ['Notes'])]), /Other: no supported/);
  assert.throws(() => parseSov([valid, sheet('east', header)]), /Duplicate worksheet/);
  assert.throws(() => parseSov([valid, sheet('West', header)]), /West: no properties/);
  assert.throws(() => schedule([' ', '']), /No properties/);
  assert.throws(() => parseSov([]), /worksheets/);
  assert.throws(() => schedule(header, ['a', 'home', 100]), /invalid row/);
  assert.throws(() => parseSov([{name: 'East', rows: [...valid.rows, ...valid.rows]}]), /invalid row/);
});
