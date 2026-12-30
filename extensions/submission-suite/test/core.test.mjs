import assert from 'node:assert/strict';
import test from 'node:test';
import { parseCents, parseSov, readSov, readSpreadsheet } from '@pagesignal/sov';
import {
  exampleFiles, importDocuments, maxFiles, parseDocument, reconcile, template, validateDocuments
} from '@pagesignal/submission';
import { ReviewSession, VersionConflict } from '@pagesignal/review';
import * as portal from '../../../web/insurance/submission/files.mjs';
import { Submission } from '../../../web/insurance/submission/review.mjs';

const select = index => ({ action: 'select', index, reviewer: 'AJ', note: 'Confirmed with the applicant' });
const request = { action: 'request', reviewer: 'AJ', note: 'Please clarify the date.' };
const withoutTimestamps = record => JSON.parse(JSON.stringify(record, (key, data) => key === 'at' ? undefined : data));

test('SDK imports, discrepancies and reviewed JSON match the portal sample', async () => {
  const docs = await importDocuments(exampleFiles());
  const browser = new Submission();
  browser.change(await portal.importDocuments(portal.exampleFiles()));
  assert.deepEqual(docs, browser.documents);
  assert.deepEqual(reconcile(docs), browser.result);
  assert.equal(browser.result.count, 3);
  assert.equal(browser.result.total, 465000000);
  assert.equal(browser.pending.length, 2);

  const session = new ReviewSession(docs);
  for (const finding of [...browser.pending]) {
    const choice = select(finding.id === 'case:effectiveDate' ? 1 : 0);
    browser.decide(finding.id, choice);
    session.decide(finding.id, choice, session.snapshot().version);
  }
  browser.approveReview('DL');
  session.approve('DL', session.snapshot().version);
  const exported = session.exportReviewed();
  assert.deepEqual(withoutTimestamps(exported), withoutTimestamps(browser.exportReviewed()));
  assert.equal(exported.history[1].selected.page, 1);
  assert.equal(exported.history[2].selected.cell, 'B3');
});

test('SOV readers preserve exact cents, blank versus zero, column order and raw evidence', async () => {
  const csv = 'Loc #,BI,Property address,Bldg Value,BPP,TIV\r\n03,0,"17 Birch, Unit 1","$1,234.50",,1300.01';
  const bytes = new TextEncoder().encode(csv);
  const rows = await readSov(bytes, 'locations.csv');
  assert.deepEqual(rows, parseSov(await readSpreadsheet(bytes, 'locations.csv')));
  const [row] = rows;
  assert.equal(row.location, '03');
  assert.equal(row.address, '17 Birch, Unit 1');
  assert.equal(row.columns.building, 'D');
  assert.equal(row.raw.building, '$1,234.50');
  assert.equal(row.building, 123450);
  assert.equal(row.bi, 0);
  assert.equal(row.contents, null);
  assert.equal(row.total, 130001);
  assert.equal(parseCents('USD 0.01'), 1);
  for (const amount of ['-1', '1.999', '1e3', '9,00', '90071992547409.92']) {
    assert.throws(() => parseCents(amount));
  }
});

test('an injected PDF reader preserves page origins and original labels alongside schedule cells', async () => {
  const pages = [
    ['ACORD 125', '  Named insured: Fictional Works  ', 'Effective date: 2027-01-01'],
    ['Business description: Studio', 'Location ID: 03', 'Building value: $45.09']
  ];
  const docs = await importDocuments([
    new File(['mock'], 'application.pdf'),
    new File([template + '\n03,1 Main,45.09,0,0,45.09'], 'locations.csv')
  ], async bytes => {
    assert.equal(new TextDecoder().decode(bytes), 'mock');
    return pages;
  });
  assert.deepEqual(docs[0].fields, parseDocument(pages).fields);
  const result = reconcile(docs);
  assert.equal(result.findings.length, 0);
  assert.equal(result.fields.namedInsured.sources[0].evidence, pages[0][1]);
  const building = result.locations[0].fields.building;
  assert.equal(building.value, 4509);
  assert.equal(building.sources[0].cell, 'C2');
  assert.equal(building.sources[1].page, 2);
  assert.equal(building.sources[1].evidence, pages[1][2]);
});

test('malformed files and invalid page, field and cell records fail without replacing the approved case', async () => {
  const first = exampleFiles()[0];
  await assert.rejects(importDocuments([]));
  await assert.rejects(importDocuments(Array(maxFiles + 1).fill(first)));
  await assert.rejects(importDocuments([first, new File(['Supplement'], first.name.toUpperCase())]));
  await assert.rejects(importDocuments([first, new File(['bad'], 'line\nbreak.txt')]));
  const docs = await importDocuments(exampleFiles());
  const session = new ReviewSession([docs[0], docs[2]]);
  session.approve('AB', 1);
  const signed = session.exportReviewed();
  for (const edit of [
    d => { d[0].fields[0].page = 2; },
    d => { d[0].fields[0].key = 'unknown'; },
    d => { d[0].fields[0].evidence = ' '; },
    d => { d[0].fields[0].value = 'Unsubstantiated LLC'; },
    d => { d[2].rows[0].address = 'Different address'; },
    d => { d[2].rows[0].location = '55'; },
    d => { d[2].rows[0].total = 1; },
    d => { d[2].rows[0].columns.total = null; },
    d => { d[2].rows[0].building = -1; },
    d => { d[2].rows[0].row = 0; },
    d => { d[2].rows[0].columns.building = '3A'; }
  ]) {
    const invalid = structuredClone(docs);
    edit(invalid);
    assert.throws(() => validateDocuments(invalid), String(edit));
    assert.throws(() => session.replace(invalid, 2), String(edit));
    assert.equal(session.snapshot().version, 2);
    assert.deepEqual(session.exportReviewed(), signed);
  }
});

test('commands require current versions and correction requests cannot authorize an export', async () => {
  const docs = await importDocuments(exampleFiles());
  const review = new ReviewSession();
  const opened = review.replace(docs, 0);
  const [date, address] = opened.pending;
  assert.equal(opened.revision, 1);
  assert.throws(() => review.decide(date.id, select(5), 1));
  assert.throws(() => review.decide(date.id, { ...select(0), note: ' ' }, 1));
  assert.equal(review.decide(date.id, request, 1).version, 2);
  assert.match(review.requests(), /Please clarify the date/);
  for (const stale of [
    () => review.replace(docs, 1),
    () => review.decide(date.id, select(1), 1),
    () => review.approve('AB', 1)
  ]) assert.throws(stale, error => error instanceof VersionConflict && error.code === 'VERSION_CONFLICT');
  assert.throws(() => review.approve('AB', 2));
  assert.throws(() => review.exportReviewed());
  review.decide(date.id, select(1), 2);
  assert.equal(review.requests(), '');
  review.decide(address.id, select(0), 3);
  assert.throws(() => review.exportReviewed());
  review.approve('AB', 4);
  assert.equal(review.exportReviewed().status, 'reviewed');
  assert.throws(() => review.approve('AB', 5));
  review.decide(date.id, { ...request, action: 'reopen' }, 5);
  assert.throws(() => review.exportReviewed());
  review.decide(date.id, select(0), 6);
  review.approve('AB', 7);
  const changed = review.replace(docs, 8);
  assert.equal(changed.revision, 2);
  assert.equal(changed.pending.length, 2);
  assert.equal(changed.signoff, null);
  assert.throws(() => review.exportReviewed());
});

test('callers cannot change review state via inputs, mutation responses, snapshots or prior exports', async () => {
  const docs = await importDocuments(exampleFiles());
  const review = new ReviewSession(docs);
  docs[0].fields[0].value = 'Changed';
  const copy = review.snapshot();
  copy.pending.length = 0;
  copy.result.findings.length = 0;
  copy.signoff = { reviewer: 'someone else' };
  assert.throws(() => review.exportReviewed());
  assert.throws(() => review.approve('AB', 1));
  const changed = review.decide('case:effectiveDate', select(0), 1);
  changed.history[1].selected.value = 'changed';
  review.decide('row:1:propertyAddress', select(0), 2);
  const signed = review.approve('AB', 3);
  signed.signoff.reviewer = 'CD';
  const exported = review.exportReviewed();
  assert.equal(exported.reviewed.reviewer, 'AB');
  assert.equal(exported.history[1].selected.value, '2027-04-01');
  assert.equal(exported.fields.namedInsured.value, 'Harbor Light Foods LLC');
  exported.documents[2].rows[1].address = 'changed';
  exported.history.length = 0;
  assert.equal(review.exportReviewed().documents[2].rows[1].address, '48 Orchard Street');
  assert.equal(review.exportReviewed().history.length, 4);
});
