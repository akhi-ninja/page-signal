import test from 'node:test';
import assert from 'node:assert/strict';
import {MemorySaver} from '@langchain/langgraph';
import {createPageWorkflow,workflowConfig} from '../extensions/orchestrator/index.mjs';
const page={image:'data:image/jpeg;base64,YQ==',text:''};
const result={document_type:'unknown',classification_status:'needs_review',fields:[],tables:[],review_notes:[]};
test('preview preserves review state and denies extra calls by default',async()=>{
 let calls=0;
 const workflow=createPageWorkflow({page,maxCalls:2,extractPage:async()=>{calls++;return result;}});
 const state=await workflow.start({recursionLimit:16});
 assert.equal(calls,1);assert.equal(state.status,'needs_review');assert.equal(state.recheckSkipped,true);
});
test('workflow thread identifiers separate tenants',()=>{
 assert.notEqual(workflowConfig({tenantId:'a',documentId:'1'}).configurable.thread_id,workflowConfig({tenantId:'b',documentId:'1'}).configurable.thread_id);
});
test('approval requires checkpoint storage',()=>assert.throws(()=>createPageWorkflow({page,extractPage:async()=>result,requireApproval:true})));

test('invalid reviewer input leaves the original pause available for a corrected decision',async()=>{
 const checkpointer=new MemorySaver();
 const config=workflowConfig({tenantId:'tenant',documentId:'retry'});
 let calls=0;
 const options={page,requireApproval:true,checkpointer,extractPage:async()=>{calls++;return result;}};
 const workflow=createPageWorkflow(options);
 const paused=await workflow.start(config);
 assert.equal(paused.__interrupt__.length,1);
 await assert.rejects(workflow.resume({approved:true,result:{...result,fields:[{label:'Missing state'}]}},config),/Correct invalid fields/);
 await assert.rejects(workflow.resume({approved:'yes'},config),/approved boolean/);
 const corrected={...result,document_type:'invoice',classification_status:'identified',review_notes:['Reviewed']};
 const final=await createPageWorkflow(options).resume({approved:true,result:corrected},config);
 assert.equal(final.status,'completed');
 assert.deepEqual(final.result,corrected);
 assert.equal(calls,1);
});

test('malformed notes require review and cannot be approved unchanged',async()=>{
 const malformed={...result,document_type:'invoice',classification_status:'identified',review_notes:[{note:'wrong shape'}]};
 const extractPage=async()=>malformed;
 const checked=await createPageWorkflow({page,extractPage}).start();
 assert.equal(checked.status,'needs_review');
 assert.ok(checked.issues.includes('invalid_result_shape'));
 const config=workflowConfig({tenantId:'tenant',documentId:'notes'});
 const workflow=createPageWorkflow({page,extractPage,checkpointer:new MemorySaver(),requireApproval:true});
 await workflow.start(config);
 await assert.rejects(workflow.resume({approved:true},config),/Correct invalid fields/);
 const final=await workflow.resume({approved:false},config);
 assert.equal(final.status,'rejected');
 assert.equal(final.result,null);
});
