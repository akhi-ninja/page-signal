import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createExtractionSpecialists, reconcileDocumentPages, validateDocumentOutput
} from '../extensions/agents/index.mjs';

const page = { text: 'Amount 100', image: 'data:image/jpeg;base64,AA==' };
const field = { label: 'Amount', section: null, value: '100', evidence: page.text, state: 'filled' };
const extract = label => createExtractionSpecialists({
  reserveModelCall: () => true,
  invoke: async () => [{ ...field, label }]
}).fields(page);

test('blank field labels fail validation even with literal evidence', async () => {
  for (const label of ['', ' \t ', 'x'.repeat(20001)]) {
    const result = { document_type: 'invoice', fields: [{ ...field, label }], tables: [] };
    assert.deepEqual(validateDocumentOutput(result, page.text), {
      status: 'needs_review', issues: ['invalid_field:0']
    });
    const review = reconcileDocumentPages([{ pageNumber: 1, documentId: 'd1', text: page.text, result }]);
    assert.equal(review.status, 'needs_review');
    assert.deepEqual(review.fields, []);
    await assert.rejects(extract(label), /Invalid field output/);
  }
});

test('specialists preserve valid labels and literal evidence', async () => {
  const fields = await extract(' Amount ');
  assert.deepEqual(fields, [{ ...field, label: ' Amount ' }]);
  assert.equal(validateDocumentOutput({ fields, tables: [] }, page.text).status, 'checks_passed');
});
