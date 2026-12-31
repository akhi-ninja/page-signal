import { createConnectorHub, mapConnectorFields } from '@pagesignal/connectors';
import { defineSchema, evaluateRules, reconcileField, validateRecord } from '@pagesignal/connectors/intelligence';
import { simulateCustomConnector, defineCustomConnector } from '@pagesignal/connectors/custom';
import { providerCatalog } from '@pagesignal/connectors/catalog';
import { discoverField, discoverPaths } from '@pagesignal/connectors/discovery';

const base = { id: 'demo', category: 'example', name: 'Demo' };
const hub = createConnectorHub([{
  ...base, synthetic: true,
  execute: async (input, signal) => {
    signal.throwIfAborted();
    return { fields: [{ key: 'ok', value: input.synthetic, evidence: 'Synthetic fixture' }] };
  }
}]);
const result = await hub.test('demo', { synthetic: true, fixture: 'A' });
if (result.status === 'candidate') {
  const fields = mapConnectorFields(result, [{ source: 'ok', target: 'valid' }]);
  for (const field of fields) if (field.status === 'candidate') field.evidence.trim();
} else {
  // @ts-expect-error an unavailable result cannot be mapped
  mapConnectorFields(result, []);
}
// @ts-expect-error the input must explicitly opt into synthetic processing
hub.test('demo', { synthetic: false });
// @ts-expect-error field evidence is mandatory
createConnectorHub([{ ...base, synthetic: true, execute: () => ({ fields: [{ key: 'ok', value: true }] }) }]);

const field = { key: 'units', type: 'number', required: true, description: 'Units' } as const;
const schema = defineSchema({ id: 'stock', version: 1, fields: [field] });
const reason: 'type_mismatch' | 'missing' | undefined = validateRecord(schema, {})[0]?.reason;
const data = { field, sourcePriority: ['a'], candidates: [{ field: 'units', value: 2, source: 'a', evidence: 'sample' }] };
const ranking = reconcileField(data);
if (ranking.status === 'conflict') ranking.recommended.evidence.trim();
const rules = [{ id: 'short', action: 'flag', all: [{ field: 'units', op: 'lt', value: 3 }] }] as const;
const matched: boolean | undefined = evaluateRules({ schema, record: { units: 2 }, rules })[0]?.matched;
// @ts-expect-error ordering comparisons require numbers
evaluateRules({ schema, record: {}, rules: [{ id: 'bad', action: 'flag', all: [{ field: 'units', op: 'gt', value: '1' }] }] });

const config = defineCustomConnector({
  ...base, endpoint: 'https://example.com', method: 'GET', mappings: [{ key: 'units', path: 'units' }]
});
for (const item of simulateCustomConnector(config, {}).fields) {
  if (item.status === 'missing') {
    // @ts-expect-error missing fields have no evidence
    item.evidence;
  }
}
for (const provider of providerCatalog) {
  if (provider.status === 'documented') provider.documentation.trim();
  else {
    // @ts-expect-error catalog-only entries have no configured endpoints
    provider.operations[0];
  }
}
const response = { units: 5 };
const paths: string[] | undefined = discoverPaths(response)[0]?.path;
const discovery = await discoverField({
  target: { definition: 'Units', type: 'number' }, sources: [{ id: 'a', response }],
  propose: async ({ evidence }) => evidence.map(({ id }) => ({ id, relevance: 'match' as const, reason: 'Units' }))
});
if (discovery.status === 'candidate') {
  const eligible: true = discovery.recommended.eligible;
} else {
  const recommendation: null = discovery.recommended;
}
