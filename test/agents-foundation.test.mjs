import test from 'node:test';
import assert from 'node:assert/strict';
import {createAgentRegistry,createSupervisor,createDocumentExtractionAdapter} from '../extensions/agents/index.mjs';
test('registry and ordered execution',async()=>{
 const registry=createAgentRegistry();
 registry.register({name:'first',execute:()=>42});
 registry.register({name:'second',execute:({outputs})=>outputs.first+1});
 assert.throws(()=>registry.register({name:'first',execute:()=>0}));
 const run=createSupervisor({registry});
 assert.equal((await run({input:null,plan:['first','second']})).second,43);
 await assert.rejects(run({input:null,plan:['first','first']}));
 await assert.rejects(run({input:null,plan:['missing']}));
});
test('document adapter enforces quota and input checks',async()=>{
 let calls=0;
 const page={text:'Invoice',image:'data:image/jpeg;base64,YQ=='};
 const extractPage=async()=>{calls++;return {document_type:'invoice'};};
 const denied=createDocumentExtractionAdapter({extractPage,reserveModelCall:()=>false});
 await assert.rejects(denied(page),/budget/);
 assert.equal(calls,0);
 const allowed=createDocumentExtractionAdapter({extractPage,reserveModelCall:()=>true});
 await assert.rejects(allowed({text:'x',image:'bad'}));
 assert.equal((await allowed(page)).document_type,'invoice');
 assert.equal(calls,1);
});
test('pre-aborted execution does not invoke agent',async()=>{
 const registry=createAgentRegistry();let calls=0;
 registry.register({name:'first',execute:()=>{calls++;}});
 const controller=new AbortController();controller.abort();
 await assert.rejects(createSupervisor({registry})({input:null,plan:['first'],signal:controller.signal}));
 assert.equal(calls,0);
});
