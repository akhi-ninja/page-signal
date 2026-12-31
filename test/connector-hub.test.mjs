import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createConnectorHub,mapConnectorFields} from '../extensions/connectors/index.mjs';
const d={id:'demo',name:'Demo',category:'test',synthetic:true,execute:()=>({fields:[{key:'name',value:'Example',evidence:'fixture'}]})};
test('catalog and evidence mapping',async()=>{const h=createConnectorHub([d]);assert.equal(h.list()[0].id,'demo');const r=await h.test('demo',{synthetic:true});assert.equal(mapConnectorFields(r,[{source:'name',target:'legal_name'}])[0].source,'demo')});
test('reject live definitions',()=>assert.throws(()=>createConnectorHub([{...d,synthetic:false}])));
test('reject missing evidence',async()=>{const h=createConnectorHub([{...d,execute:()=>({fields:[{key:'name',value:'x'}]})}]);assert.equal((await h.test('demo',{synthetic:true})).status,'unavailable')});
test('browser parity',()=>assert.equal(readFileSync(new URL('../extensions/connectors/index.mjs',import.meta.url),'utf8'),readFileSync(new URL('../web/connectors/engine/connector-hub.mjs',import.meta.url),'utf8')));

test('mapping revalidates candidate fields, evidence and provenance', async () => {
  const hub = createConnectorHub([d]);
  const result = await hub.test('demo', { synthetic: true });
  const map = candidate => mapConnectorFields(candidate, [{ source: 'name', target: 'legal_name' }]);
  const field = result.fields[0];
  for (const invalid of [
    { value: NaN }, { value: Infinity }, { value: null }, { value: {} },
    { evidence: '  ' }, { evidence: 123 }, { key: '$name' }, { source: 'other' }
  ]) {
    assert.throws(() => map({ ...result, fields: [{ ...field, ...invalid }] }), TypeError);
  }
  assert.throws(() => map({ ...result, fields: [field, field] }), TypeError);
  assert.throws(() => map({ ...result, fields: [field, ,] }), TypeError);
  assert.throws(() => map({ ...result, connectorId: 'other' }), TypeError);
  assert.throws(() => map({ ...result, requiresReview: false }), TypeError);
});

test('hub and mapper preserve zero, false and unmapped fields', async () => {
  const fields = [
    { key: 'amount', value: 0, evidence: 'fixture 0' },
    { key: 'active', value: false, evidence: 'fixture false' }
  ];
  const hub = createConnectorHub([{ ...d, execute: () => ({ fields }) }]);
  const result = await hub.test('demo', { synthetic: true });
  const mapped = mapConnectorFields(result, [
    { source: 'amount', target: 'total' },
    { source: 'active', target: 'is_active' },
    { source: 'other', target: 'missing' }
  ]);
  assert.deepEqual(mapped, [
    { ...fields[0], source: 'demo', canonicalKey: 'total', status: 'candidate' },
    { ...fields[1], source: 'demo', canonicalKey: 'is_active', status: 'candidate' },
    { canonicalKey: 'missing', status: 'missing' }
  ]);
});

test('hub returns unavailable on invalid evidence or duplicate keys', async () => {
  const field = d.execute().fields[0];
  for (const fields of [[{ ...field, value: NaN }], [{ ...field, evidence: ' ' }], [field, field]]) {
    const hub = createConnectorHub([{ ...d, execute: () => ({ fields }) }]);
    const result = await hub.test('demo', { synthetic: true });
    assert.equal(result.status, 'unavailable');
    assert.deepEqual(result.fields, []);
  }
});
