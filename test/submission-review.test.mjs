import test from 'node:test';
import assert from 'node:assert/strict';
import { exampleFiles, importDocuments, template } from '../web/insurance/submission/files.mjs';
import { reconcile } from '../web/insurance/submission/reconcile.mjs';
import { Submission } from '../web/insurance/submission/review.mjs';

const file = (name, body) => new File([body], name);
const application = 'Application\nApplicant name: Harbor LLC\nProposed effective date: 2027-01-01\nDescription of operations: Bakery';
const packet = (rows, extra = '') => importDocuments([
  file('app.txt', application + '\n' + extra),
  file('sov.csv', template + '\n' + rows)
]);
const choose = index => ({ action: 'select', index, reviewer: ' AB ', note: 'Checked against source' });
const request = { action: 'request', reviewer: 'CD', note: 'Please confirm the effective date.' };

test('the example goes through intake, correction request, source selection, sign-off and a detached export', async () => {
  const review = new Submission();
  review.change(await importDocuments(exampleFiles()));
  assert.equal(review.result.count, 3);
  assert.equal(review.result.total, 465000000);
  assert.equal(review.pending.length, 2);
  assert.equal(review.result.fields.effectiveDate.value, null);
  assert.throws(() => review.approveReview('AB'));
  review.decide('case:effectiveDate', request);
  assert.match(review.requests(), /Please confirm the effective date/);
  assert.throws(() => review.approveReview('AB'));
  review.decide('case:effectiveDate', choose(1));
  assert.equal(review.requests(), '');
  review.decide('row:1:propertyAddress', choose(0));
  assert.equal(review.pending.length, 0);
  assert.throws(() => review.exportReviewed());
  assert.throws(() => review.approveReview(' '));
  review.approveReview('EF');
  const result = review.exportReviewed();
  assert.equal(result.amountUnit, 'cents');
  assert.equal(result.currency, 'USD');
  assert.equal(result.reviewed.reviewer, 'EF');
  assert.equal(result.fields.effectiveDate.value, '2027-05-01');
  assert.equal(result.locations[1].fields.propertyAddress.value, '48 Orchard Street');
  assert.deepEqual(result.history.map(e => e.action), ['files', 'request', 'select', 'select', 'reviewed']);
  assert.equal(result.history[2].reviewer, 'AB');
  assert.equal(result.history[2].selected.document, 'Supplement.txt');
  assert.equal(result.history[2].selected.page, 1);
  assert.deepEqual(result.history[3].selected, {
    document: 'Locations.csv', sheet: 'CSV', row: 3, cell: 'B3', evidence: '48 Orchard Street', value: '48 Orchard Street'
  });
  result.history.length = 0;
  assert.equal(review.exportReviewed().history.length, 5);
});

test('reopening a decision or replacing evidence requires a fresh review and retains revision history', async () => {
  const review = new Submission();
  const docs = await importDocuments(exampleFiles());
  review.change(docs);
  for (const item of review.pending) review.decide(item.id, choose(0));
  review.approveReview('AB');
  review.decide('case:effectiveDate', { ...request, action: 'reopen' });
  assert.throws(() => review.exportReviewed());
  assert.equal(review.pending.length, 1);
  review.decide('case:effectiveDate', choose(1));
  assert.throws(() => review.exportReviewed());
  review.approveReview('CD');
  assert.equal(review.exportReviewed().reviewed.reviewer, 'CD');
  review.change(await importDocuments(exampleFiles()));
  assert.equal(review.pending.length, 2);
  assert.equal(review.decisions.size, 0);
  assert.throws(() => review.exportReviewed());
  review.change(docs.filter(d => d.name !== 'Supplement.txt'));
  assert.throws(() => review.exportReviewed());
  review.approveReview('EF');
  const updated = review.exportReviewed();
  assert.equal(updated.revision, 3);
  assert.equal(updated.fields.effectiveDate.value, '2027-04-01');
  assert.deepEqual(updated.history.filter(e => e.action === 'reviewed').map(e => e.revision), [1, 1, 3]);
});

test('bad files, duplicate names, excessive batches and invalid decisions never partially change a review', async () => {
  const review = new Submission();
  const docs = await importDocuments(exampleFiles());
  review.change(docs);
  const first = exampleFiles()[0];
  for (const bad of [
    file('empty.txt', ''), file('blank.txt', 'Application\f '), file('broken.txt', new Uint8Array([255])),
    file('huge.csv', new Uint8Array(5 * 1024 * 1024 + 1)), file('legacy.xls', 'binary'),
    file('broken.xlsx', 'invalid'), file('bad.csv', 'Address,TIV\nMain,-1')
  ]) {
    await assert.rejects(async () => review.change(await importDocuments([first, bad])), error => error.message.includes(bad.name));
  }
  await assert.rejects(importDocuments([]));
  await assert.rejects(importDocuments(Array(11).fill(first)));
  assert.throws(() => review.change([...docs, { ...docs[0], name: 'APPLICATION.TXT' }]), /Duplicate/);
  assert.throws(() => review.change(Array(11).fill(docs[0])));
  for (const bad of [choose(2), { ...choose(0), reviewer: ' ' }, { ...choose(0), note: '' }, { ...request, action: 'ignore' }]) {
    assert.throws(() => review.decide('case:effectiveDate', bad));
  }
  assert.throws(() => review.decide('missing', choose(0)));
  assert.equal(review.revision, 1);
  assert.equal(review.history.length, 1);
  assert.equal(review.documents.length, 3);
  assert.equal(review.pending.length, 2);
});

test('source aliases normalize across a PDF text adapter and a reordered CSV while preserving page and cell', async () => {
  const docs = await importDocuments([
    file('Form.PDF', 'synthetic bytes'),
    file('Values.CSV', 'TIV,Street Address,Loc. #,BPP,Bldg Value,BI\n"1,200.50",1 Main St,A,200,1000,.50')
  ], async () => [application.split('\n'), ['Location ID: a', 'Property address: 1 MAIN  ST', 'Building value: $1,000.00']]);
  const result = reconcile(docs);
  assert.deepEqual(result.findings, []);
  assert.equal(result.total, 120050);
  const sources = result.locations[0].fields.building.sources;
  assert.equal(sources.find(s => s.document === 'Values.CSV').cell, 'E2');
  assert.deepEqual(sources.find(s => s.document === 'Form.PDF'),
    {document: 'Form.PDF', page: 2, evidence: 'Building value: $1,000.00', value: '$1,000.00'});
  await assert.rejects(importDocuments([file('scan.pdf', 'synthetic')], async () => [['Title'], []]), /scan\.pdf/);
});

test('missing evidence, duplicate identities and unassigned locations cannot be resolved by choosing a value', async () => {
  const row = 'A,1 Main St,100,0,0,100';
  const single = reconcile(await packet(row, 'Building value: 100'));
  assert.equal(single.locations[0].fields.building.sources.length, 2);
  for (const second of ['a,Other St,10,0,0,10', ',1 MAIN ST,100,0,0,100']) {
    const duplicate = reconcile(await packet(row + '\n' + second));
    assert.equal(duplicate.total, null);
    assert.equal(duplicate.count, null);
    assert.ok(duplicate.findings.some(f => !f.allowed.length));
  }
  const review = new Submission();
  for (const docs of [
    await packet(row + '\nB,2 Main St,50,0,0,50', 'Building: 50'),
    await packet(row, 'Location ID: B\nBuilding: 50'),
    await packet('A,,100,0,0,100'),
    await packet('A,1 Main St,100,,,'),
    (await packet(row)).slice(0, 1)
  ]) {
    review.change(docs);
    assert.ok(review.pending.some(f => !f.allowed.length));
    assert.throws(() => review.decide(review.pending[0].id, choose(0)));
    assert.throws(() => review.approveReview('AB'));
  }
});

test('a conflicting TIV must agree with the components and cannot undercut a known partial value', async () => {
  const review = new Submission();
  review.change(await packet('1,1 Main,100,0,0,50'));
  const [conflict] = review.pending;
  assert.equal(conflict.allowed.length, 1);
  assert.equal(conflict.sources[conflict.allowed[0]].value, 10000);
  const declared = conflict.sources.findIndex(s => s.value === 5000);
  assert.notEqual(declared, -1);
  assert.throws(() => review.decide(conflict.id, choose(declared)));
  review.decide(conflict.id, choose(conflict.allowed[0]));
  review.approveReview('AB');
  assert.equal(review.exportReviewed().total, 10000);
  review.change(await packet('1,1 Main,100,,,50'));
  assert.ok(review.pending.length);
  assert.throws(() => review.approveReview('AB'));
});

test('changing a component recalculates the total and reopens a prior confirmation of the aggregate', async () => {
  const review = new Submission();
  review.change(await packet('1,1 Main,100,10,0,\n2,2 Main,0,0,0,0',
    'Total insured value: $150\nLocation count: 3\nLocation 1 Building: $120'));
  review.decide('row:0:building', choose(0));
  assert.equal(review.result.total, 11000);
  for (const field of ['locationCount', 'totalInsuredValue']) {
    const issue = review.pending.find(f => f.id === 'case:' + field);
    assert.deepEqual(issue.allowed, [0]);
    assert.throws(() => review.decide(issue.id, choose(1)));
    review.decide(issue.id, choose(0));
  }
  review.approveReview('AB');
  review.decide('row:0:building', choose(1));
  assert.equal(review.result.total, 13000);
  assert.deepEqual(review.pending.map(f => f.id), ['case:totalInsuredValue']);
  assert.throws(() => review.exportReviewed());
  review.decide('case:totalInsuredValue', choose(0));
  review.approveReview('AB');
  assert.equal(review.exportReviewed().fields.totalInsuredValue.value, 13000);
});

test('zero is a supported total, while aggregate overflow fails even if the rows are individually safe', async () => {
  const review = new Submission();
  review.change(await packet('1,1 Main,0,0,0,'));
  review.approveReview('AB');
  assert.equal(review.exportReviewed().total, 0);
  const overflow = await packet('1,1 Main,,,,90071992547409.91\n2,2 Main,,,,0.01');
  assert.throws(() => review.change(overflow), /safe/);
  assert.equal(review.exportReviewed().total, 0);
});

test('a matching supplement can supply missing location TIV without bypassing component checks', async () => {
  const review = new Submission();
  const row = 'A,1 Main St,100,,,';
  review.change(await packet(row, 'Location ID: A\nLocation TIV: 120.50'));
  assert.equal(review.pending.length, 0);
  review.approveReview('AB');
  const exported = review.exportReviewed();
  assert.equal(exported.total, 12050);
  assert.equal(exported.locations[0].fields.locationTotal.sources[0].document, 'app.txt');
  review.change(await packet(row, 'Location ID: A\nLocation TIV: 90'));
  assert.equal(review.result.total, null);
  assert.ok(review.pending.some(f => f.id === 'row:0:subtotal'));
  review.change(await packet(row, 'Location ID: B\nLocation TIV: 120.50'));
  assert.ok(review.pending.some(f => f.id === 'row:0:incomplete'));
  assert.throws(() => review.approveReview('AB'));
});
