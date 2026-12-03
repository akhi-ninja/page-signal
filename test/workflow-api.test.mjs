import {test} from 'node:test';
import assert from 'node:assert/strict';
import {workflowApi} from '../lib/workflow-api.mjs';
const base='https://example.test/api/v1/workflows/';
const post=(action,body)=>workflowApi(new Request(base+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}));
test('template validates and executes without external services',async()=>{
 const {templates}=await (await workflowApi(new Request(base+'templates'))).json();
 const definition=templates[0].definition;
 assert.equal((await post('validate',{definition})).status,200);
 const response=await post('execute',{definition,input:{name:'PageSignal'}});
 assert.equal(response.status,200);
 assert.deepEqual((await response.json()).outputs.end,{start:{name:'PageSignal'}});
});
test('rejects unsupported node types, oversized payloads and methods',async()=>{
 assert.equal((await post('execute',{definition:{schemaVersion:1,nodes:[{id:'start',type:'external',config:{}}],edges:[]}})).status,400);
 assert.equal((await post('execute',{input:'x'.repeat(66000)})).status,413);
 assert.equal((await workflowApi(new Request(base+'execute'))).status,405);
 assert.equal((await workflowApi(new Request(base+'validate',{method:'POST',body:'{}'}))).status,415);
});
