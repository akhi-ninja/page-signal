import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {intelligenceApi,intelligencePaths} from '../lib/intelligence-api.mjs';
import {workflowPaths} from '../lib/workflow-api.mjs';
const base='https://example.test/api/v1/';
const get=path=>intelligenceApi(new Request(base+path));
const post=(path,body)=>intelligenceApi(new Request(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}));
async function ok(response){const r=await response;assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');return r.json();}
const schema={id:'sample',version:1,fields:[{key:'amount',type:'number',description:'Amount',required:true}]};
test('agent discovery and deterministic execution',async()=>{
 assert.deepEqual((await ok(get('agents'))).agents,['document-classification']);
 const result=await ok(post('agents/execute',{agent:'document-classification',input:{text:'INVOICE'}}));
 assert.equal(result.paidCalls,0);assert.ok(result.outputs['document-classification']);
 assert.equal((await post('agents/execute',{agent:'unknown',input:{text:'INVOICE'}})).status,400);
});
test('connector catalog, execution and mapping',async()=>{
 assert.ok((await ok(get('connectors/catalog'))).providers.length>0);
 assert.equal((await ok(get('connectors'))).connectors[0].id,'sample-business');
 const result=await ok(post('connectors/execute',{connector:'sample-business',input:{synthetic:true}}));
 assert.equal(result.requiresReview,true);
 const mapped=await ok(post('data/map',{result,mappings:[{source:'name',target:'company_name'},{source:'absent',target:'missing_field'}]}));
 assert.equal(mapped.fields[0].value,'Example Company');assert.equal(mapped.fields[1].status,'missing');
 assert.equal((await post('connectors/execute',{connector:'sample-business',input:{synthetic:false}})).status,400);
});
test('structural discovery and offline transformation',async()=>{
 assert.deepEqual((await ok(post('schema/discover',{response:{a:{b:42}}}))).paths,[{path:['a','b'],value:42}]);
 const result=await ok(post('data/transform',{config:{id:'sample',name:'Sample',method:'GET',endpoint:'https://example.invalid/',mappings:[{key:'amount',path:'data.amount'}]},response:{data:{amount:42}}}));
 assert.equal(result.fields[0].value,42);assert.equal(result.synthetic,true);
});
test('reconciliation retains conflict and source evidence',async()=>{
 const result=await ok(post('data/reconcile',{field:{key:'amount',type:'number'},sourcePriority:['a','b'],candidates:[{field:'amount',value:42,source:'a',evidence:'42'},{field:'amount',value:43,source:'b',evidence:'43'}]}));
 assert.equal(result.status,'conflict');assert.equal(result.recommended.value,42);assert.equal(result.requiresReview,true);
});
test('schema validation and deterministic review rules',async()=>{
 assert.equal((await ok(post('data/validate',{schema,record:{amount:42}}))).valid,true);
 assert.deepEqual((await ok(post('data/validate',{schema,record:{amount:'42'}}))).issues,[{field:'amount',reason:'type_mismatch'}]);
 const result=await ok(post('data/rules',{schema,record:{amount:42},rules:[{id:'limit',all:[{field:'amount',op:'gt',value:40}],action:'refer'}]}));
 assert.equal(result.results[0].matched,true);
});
test('rejects invalid methods, malformed JSON, oversized and unsafe structures',async()=>{
 assert.equal((await get('data/map')).status,405);
 assert.equal((await get('agents/unknown')).status,404);
 assert.equal((await intelligenceApi(new Request(base+'data/map',{method:'POST',body:'{}'}))).status,415);
 assert.equal((await intelligenceApi(new Request(base+'data/map',{method:'POST',headers:{'Content-Type':'application/json'},body:'{'}))).status,400);
 assert.equal((await post('schema/discover',{response:'x'.repeat(66000)})).status,413);
 assert.equal((await post('schema/discover',{response:Array(201).fill(1)})).status,400);
 assert.equal((await post('schema/discover',JSON.parse('{"response":{"__proto__":{"polluted":true}}}'))).status,400);
 let deep=1;for(let i=0;i<22;i++)deep={a:deep};
 assert.equal((await post('schema/discover',{response:deep})).status,400);
 assert.equal((await post('data/map',{result:{synthetic:true,status:'candidate',fields:[null]},mappings:[]})).status,400);
});
test('all versioned endpoints have documented success contracts',async()=>{
 const spec=JSON.parse(await readFile(new URL('../web/openapi.json',import.meta.url),'utf8'));
 const paths=[...workflowPaths,...intelligencePaths];assert.equal(new Set(paths).size,15);
 for(const path of paths){const op=spec.paths[path]?.get??spec.paths[path]?.post;assert.ok(op?.responses?.['200']?.content?.['application/json']?.schema,path);}
});
