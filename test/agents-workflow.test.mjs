import test from 'node:test';
import assert from 'node:assert/strict';
import {MemorySaver} from '@langchain/langgraph';
import {createAgentWorkflow} from '../extensions/orchestrator/index.mjs';
import {classifyDocument,createExtractionSpecialists,createModelRouter,validateDocumentOutput} from '../extensions/agents/index.mjs';
const page={text:'Invoice 123',image:'data:image/jpeg;base64,YQ=='};
const field={label:'Invoice',section:null,value:'123',evidence:'Invoice 123',state:'filled'};
const options={page,classify:classifyDocument,extractFields:async()=>[field],validate:validateDocumentOutput};
test('specialist graph uses shared model budget and skips disabled stages',async()=>{
 const router=createModelRouter({models:[{id:'synthetic',kinds:['fields'],estimatedMicros:1,invoke:async()=>[field]}],routes:{fields:['synthetic']},reserve:()=>true});
 const specialists=createExtractionSpecialists({invoke:router.invoke,reserveModelCall:()=>true});
 const workflow=createAgentWorkflow({...options,extractFields:specialists.fields});
 const state=await workflow.start();
 assert.equal(state.status,'completed');
 assert.deepEqual(state.fields,[field]);
 assert.equal(router.snapshot().calls,1);
});
test('independent stages execute concurrently and preserve partial results',async()=>{
 let started=false;
 const workflow=createAgentWorkflow({...options,enableTables:true,extractFields:async()=>{await Promise.resolve();assert.equal(started,true);return [field];},extractTables:async()=>{started=true;throw new Error('private error');}});
 const state=await workflow.start();
 assert.equal(state.status,'needs_review');
 assert.deepEqual(state.fields,[field]);
 assert.ok(state.issues.includes('tables_failed'));
 assert.equal(state.issues.includes('private error'),false);
});
test('checkpoint review resumes without rerunning extraction',async()=>{
 let calls=0;
 const workflow=createAgentWorkflow({...options,extractFields:async()=>{calls++;return [field];},checkpointer:new MemorySaver(),requireApproval:true});
 const config={configurable:{thread_id:'synthetic-agent-review'},recursionLimit:16};
 await workflow.start(config);
 const state=await workflow.resume({approved:true},config);
 assert.equal(state.status,'review_acknowledged');
 assert.equal(calls,1);
});
test('review requires checkpointer and enabled stages require adapters',()=>{
 assert.throws(()=>createAgentWorkflow({...options,requireApproval:true}),/Missing workflow adapters/);
 assert.throws(()=>createAgentWorkflow({...options,enableLayout:true}),/Missing workflow adapters/);
});
