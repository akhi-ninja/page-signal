import assert from 'node:assert/strict';
import test from 'node:test';
import { parseDocument } from '../web/insurance/submission/intake.mjs';

test('application keeps conflicting candidates and the original page and source line', () => {
  const result = parseDocument([
    ['ACORD 125 (2024/01)', '  Named   insured : Harbor LLC ', 'Proposed effective date: 2027-01-01', 'Applicant name: Harbor Inc'],
    ['MAILING ADDRESS = 9 Oak St', 'Description of operations: Repair: industrial equipment', 'Number of locations: 2', 'TIV: $1,234.56']
  ]);
  assert.equal(result.type, 'ACORD 125');
  assert.deepEqual(result.fields[0], {key:'namedInsured', value:'Harbor LLC', page:1, evidence:'  Named   insured : Harbor LLC '});
  assert.deepEqual(result.fields.slice(1).map(f => [f.key, f.value, f.page]), [
    ['effectiveDate', '2027-01-01', 1], ['namedInsured', 'Harbor Inc', 1], ['mailingAddress', '9 Oak St', 2],
    ['businessDescription', 'Repair: industrial equipment', 2], ['locationCount', '2', 2], ['totalInsuredValue', '$1,234.56', 2]
  ]);
});

test('location evidence uses explicit, page-local IDs and keeps global totals distinct', () => {
  const result = parseDocument([
    ['ACORD 140', 'Location ID: A-01', 'Property address: 101 Main', 'Building value: $90', 'Location 02 Contents value: $50',
     'Business income: 10', 'TIV: $100', 'Location #02', 'Location address: 22 West', 'Location total: 50', 'Grand total insured value: $150'],
    ['Contents: 101', 'Location 03: Building value: 202', 'Location ID:', 'Property address: 7 East']
  ]);
  assert.equal(result.type, 'ACORD 140');
  assert.deepEqual(result.fields.map(f => [f.key, f.location, f.value]), [
    ['propertyAddress', 'A-01', '101 Main'], ['building', 'A-01', '$90'], ['contents', '02', '$50'],
    ['bi', 'A-01', '10'], ['locationTotal', 'A-01', '$100'], ['propertyAddress', '02', '22 West'],
    ['locationTotal', '02', '50'], ['totalInsuredValue', undefined, '$150'], ['contents', undefined, '101'],
    ['building', '03', '202'], ['propertyAddress', undefined, '7 East']
  ]);
});

test('unit suffixes preserve location scope and only blank IDs can clear explicit scope', () => {
  const result = parseDocument([[
    'Location ID: A', 'Location total (USD): 50', 'Location B Building value ($): 20',
    'Location total (TIV): 50', 'Location ID:', 'Total insured value (TIV): 70'
  ]]);
  assert.deepEqual(result.fields.map(f => [f.key, f.location, f.value]), [
    ['locationTotal', 'A', '50'], ['building', 'B', '20'], ['locationTotal', 'A', '50'], ['totalInsuredValue', undefined, '70']
  ]);
  assert.throws(() => parseDocument([['Location ID: A', 'Location ID: ???', 'Building: 90']]), /Invalid location ID on page 1/);
});

test('historical pages and their continuations do not supply proposed dates or property limits', () => {
  for (const [title, type] of [['Prior policy', 'Prior policy'], ['Loss runs', 'Loss run'], ['Loss History Report — 2026', 'Loss run']]) {
    const pages = [[title, 'Insured: Harbor LLC', 'Effective date: 2023-01-01'], ['TIV: $100', 'Policy effective date: 2022-01-01']];
    assert.deepEqual(parseDocument(pages), {type, fields:[{key:'namedInsured', value:'Harbor LLC', page:1, evidence:'Insured: Harbor LLC'}]});
    const mixed = parseDocument([...pages, ['Application', 'Effective date: 2027-01-01']]);
    assert.equal(mixed.type, 'Mixed documents');
    assert.deepEqual(mixed.fields.map(f => f.value), ['Harbor LLC', '2027-01-01']);
  }
});

test('classification is content based and does not infer values from prose or blank fields', () => {
  assert.deepEqual(parseDocument([['Memo', 'Unknown: Harbor', 'Business description:', 'Three locations', 'Locations: about 3']]),
    {type:'Unclassified', fields:[]});
  assert.equal(parseDocument([['Property schedule', 'Description of operations: loss run analysis']]).type, 'Property schedule');
  assert.equal(parseDocument([['Commercial property supplement']]).type, 'Supplement');
});

test('prior policy and report date labels in an application do not hide proposed coverage', () => {
  const result = parseDocument([[
    'ACORD 125: application', 'Prior policy number: A', 'Loss report date: 2026-01-20',
    'Prior policy effective date: 2026-01-01', 'Proposed effective date: 2027-01-01', 'Total insured value (TIV): 123'
  ]]);
  assert.equal(result.type, 'ACORD 125');
  assert.deepEqual(result.fields.map(f => f.value), ['2027-01-01', '123']);
});

test('malformed or oversized inputs fail explicitly without partial extraction', () => {
  for (const input of [[], ['bad'], [[null]], Array(11).fill([]), [['x'.repeat(100001)]], [Array(10001).fill('')], [Array(2001).fill('TIV: 2')]]) {
    assert.throws(() => parseDocument(input), /Expected|exceeds|candidates/);
  }
});
