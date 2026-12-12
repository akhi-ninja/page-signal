import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runJourney, sampleLines } from './enterprise.mjs';

test('insurance browser risk modules match the package', () => {
  for (const file of ['risk-intelligence.mjs', 'risk-catalog.mjs']) {
    const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.equal(read('./engine/' + file), read('../../extensions/insurance/' + file));
  }
});

test('review follows the extracted page and stays out of proposed PolicyCenter exports', async () => {
  const pages = [sampleLines.filter(l => !l.startsWith('Business description')),
    ['Business description: Retail bakery delivering with three vans']];
  const { riskReview, payload } = await runJourney(pages, 'complete', true);
  assert.equal(riskReview.sources[0].page, 2);
  assert.deepEqual(riskReview.activities.map(a => a.id), ['delivery', 'vehicles']);
  assert.equal(payload.fields.businessDescription, 'Retail bakery delivering with three vans');
  assert.equal(payload.status, 'needs_review');
  assert.ok(!JSON.stringify(payload).includes('311811'));
  assert.ok(!Object.hasOwn(payload, 'riskReview'));
  assert.equal((await runJourney(pages, 'complete', false)).payload, null);
});

test('conflicts from other documents block risk analysis and the existing handoff', async () => {
  const agent = [{ page: 1, result: { fields: [
    { label: 'Business description', state: 'filled', value: 'Commercial roofing', evidence: 'Commercial roofing' }
  ] } }];
  const result = await runJourney(sampleLines, 'complete', true, [], agent);
  assert.equal(result.payload, null);
  assert.equal(result.riskReview.reason, 'conflicting_description');
  assert.deepEqual(result.riskReview.similar, []);
});
