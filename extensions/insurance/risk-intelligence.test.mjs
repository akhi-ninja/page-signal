import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeBusiness, reviewBusinessDescription, rankSimilarBusinesses } from '@pagesignal/insurance/risk-intelligence';
import { prepareCommercialSubmission } from './commercial.mjs';
import { evaluateAppetite } from './appetite.mjs';

const pickup = 'Retail bakery with in-store pickup only.';
const route = 'Retail bakery, delivers daily using three company-owned vans.';
const ids = items => items.map(x => x.id);
function application(...values) {
  return prepareCommercialSubmission({
    id: 'test', lineOfBusiness: 'general-liability',
    documents: values.map((value, i) => ({
      id: 'application-' + i,
      pages: [{ page: i + 1, result: { fields: [
        { label: 'Description of operations', value, state: 'filled', evidence: 'Description of operations: ' + value }
      ] } }]
    }))
  });
}

test('same line and revenue, different operations, no appetite override', () => {
  const profile = { id: 'sample', version: '1', currency: 'USD', maxRevenueMinor: 100000000,
    allowedLines: ['general-liability'] };
  const appetite = businessDescription => evaluateAppetite({
    lineOfBusiness: 'general-liability', currency: 'USD', revenueMinor: 50000000, businessDescription
  }, profile);
  const a = reviewBusinessDescription(application(pickup));
  const b = reviewBusinessDescription(application(route));
  assert.equal(a.industries[0].naics, '311811');
  assert.equal(b.industries[0].sic, '5461');
  assert.deepEqual(ids(a.activities), ['pickup']);
  assert.deepEqual(ids(b.activities), ['delivery', 'vehicles']);
  assert.equal(a.similar[0].id, 'bakery-counter');
  assert.equal(b.similar[0].id, 'bakery-route');
  assert.deepEqual(b.similar[0].shared, ['Retail bakery', 'Delivery operations', 'Vehicle use']);
  assert.ok(b.similar.every(r => r.synthetic && r.similarity > 0 && r.similarity <= 1));
  assert.equal(b.status, 'needs_review');
  assert.equal(appetite(pickup).outcome, 'candidate');
  assert.deepEqual(appetite(pickup), appetite(route));
});

test('preserves exact UTF-16 spans, page references and unrelated findings', () => {
  const desc = '🏠 A commercial roofing contractor with 25 employees, eight vehicles and subcontracted installation crews.';
  const submission = application(desc, desc);
  const original = structuredClone(submission);
  const review = reviewBusinessDescription(submission);
  assert.deepEqual(review.sources.map(s => [s.documentId, s.page]), [['application-0', 1], ['application-1', 2]]);
  assert.deepEqual(ids(review.activities), ['vehicles', 'workforce', 'subcontract', 'heights']);
  for (const item of [...review.industries, ...review.activities]) {
    for (const span of item.evidence) assert.equal(desc.slice(span.start, span.end), span.text);
  }
  assert.deepEqual(structuredClone(submission), original);
});

test('withholds matching for conflict, incomplete evidence or excessive input', () => {
  const missing = application(route);
  missing.fields.businessDescription.sources[0].excerpt = ' ';
  for (const [submission, reason] of [
    [application(pickup, route), 'conflicting_description'], [application(), 'missing_description'],
    [application('a'.repeat(2001)), 'description_too_long'], [missing, 'missing_evidence']
  ]) {
    const r = reviewBusinessDescription(submission);
    assert.equal(r.reason, reason);
    assert.deepEqual([r.similar, r.activities, r.industries], [[], [], []]);
  }
  assert.throws(() => reviewBusinessDescription({}), TypeError);
  for (const t of [null, 7, 'a'.repeat(2001)]) assert.throws(() => analyzeBusiness(t), TypeError);
});

test('starter classifications are candidates. Ambiguity and missing information remain visible', () => {
  for (const [text, naics, sic] of [
    ['RepairS flat roofs', '238160', '1761'], ['Cleans offices', '561720', '7349'],
    ['Auto repair shop', '811111', '7538'], ['Plumbers', '238220', '1711'],
    ['Local freight hauling', '484110', '4212'], ['Drone photography', '541922', '7335'],
    ['Fresh seafood wholesaler', '424460', '5146']
  ]) {
    const r = analyzeBusiness(text);
    assert.deepEqual(r.industries.map(i => [i.naics, i.sic]), [[naics, sic]]);
    assert.equal(r.status, 'needs_review');
  }
  const mixed = analyzeBusiness('Plumbing services and roofing');
  assert.equal(mixed.reason, 'multiple_industries');
  assert.equal(mixed.industries.length, 2);
  assert.equal(analyzeBusiness(' ').reason, 'missing_description');
  assert.equal(analyzeBusiness('Wholesale distribution').reason, 'unknown_industry');
  assert.deepEqual(analyzeBusiness('Contemporary sculpture').similar, []);
  assert.deepEqual(ids(analyzeBusiness('Customer delivery').industries), []);
});

test('negated, contradictory and qualified evidence does not become a positive signal', () => {
  for (const text of ['No deliveries or company vans', 'Delivery: none', 'Without trucks or employees',
    'Does not use subcontractors', 'Retail bakery without delivery', 'May use drones', 'Vehicles?',
    'we deliver every day, but no deliveries now', 'Not a roofing company', '0 employees']) {
    const r = analyzeBusiness(text);
    assert.deepEqual(r.activities, [], text);
    assert.ok(r.qualified.length, text);
    assert.ok(r.qualified.every(x => x.evidence.some(e => e.qualified)));
  }
  const r = analyzeBusiness('No deliveries, but customer pickup is offered.');
  assert.deepEqual(ids(r.activities), ['pickup']);
  assert.deepEqual(ids(r.qualified), ['delivery']);
  assert.ok(r.similar.every(s => !s.shared.includes('Delivery operations')));
});

test('caller vectors use stable positive cosine retrieval, scoped to the supplied examples', () => {
  const query = { model: 'local-v1', vector: [1, 0] };
  const refs = [[0, 1], [-1, 0], [1, 1], [8, 0], [Number.MAX_VALUE, 0]].map((vector, i) =>
    ({ ...query, id: 'r' + i, vector, secret: 'private' }));
  assert.deepEqual(rankSimilarBusinesses(query, refs.toReversed(), 2), [
    { id: 'r3', similarity: 1 }, { id: 'r4', similarity: 1 }
  ]);
  assert.deepEqual(ids(rankSimilarBusinesses(query, refs)), ['r3', 'r4', 'r2']);
  assert.deepEqual(rankSimilarBusinesses(query, []), []);
  const ref = refs[0];
  for (const bad of [{ vector: [] }, { vector: [1] }, { vector: [Infinity, 2] }, { vector: [0, 0] },
    { vector: [NaN, 0] }, { model: 'other' }, { id: '' }, { vector: Array(2) }]) {
    assert.throws(() => rankSimilarBusinesses(query, [{ ...ref, ...bad }]), TypeError);
  }
  assert.throws(() => rankSimilarBusinesses(query, [ref, ref]), TypeError);
  assert.throws(() => rankSimilarBusinesses(query, refs, 0), TypeError);
  assert.throws(() => rankSimilarBusinesses(query, refs, 21), TypeError);
  assert.throws(() => rankSimilarBusinesses({ ...query, vector: [0] }, []), TypeError);
});

test('custom profiles may omit the description without failing the submission', () => {
  const lineOfBusiness = 'commercial-property';
  const prepared = prepareCommercialSubmission(
    { id: 'custom', lineOfBusiness, documents: [] },
    { lineOfBusiness, version: '1', fields: [{ key: 'name', aliases: ['Name'], required: true }] }
  );
  const review = reviewBusinessDescription(prepared);
  assert.equal(review.reason, 'missing_description');
  assert.equal(review.status, 'needs_review');
  assert.deepEqual(review.similar, []);
  assert.throws(() => reviewBusinessDescription({ fields: [], findings: [] }), TypeError);
  assert.throws(() => reviewBusinessDescription({ fields: { businessDescription: {} }, findings: [] }), TypeError);
});
