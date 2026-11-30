import test from 'node:test';
import assert from 'node:assert/strict';
import {createDocumentAgentWorkflow} from '../extensions/orchestrator/index.mjs';
import {classifyDocument,validateDocumentOutput,reconcileDocumentPages,createModelRouter,createExtractionSpecialists,createTargetedRecheckAgent} from '../extensions/agents/index.mjs';
const field={label:'Invoice',section:null,value:'123',evidence:'Invoice 123',state:'filled'};
const page=(pageNumber,text='Invoice 123')=>({pageNumber,documentId:'synthetic',text,image:'data:image/jpeg;base64,YQ=='});
const base={classify:classifyDocument,validate:validateDocumentOutput,reconcile:reconcileDocumentPages};
test('document graph shares budget across pages and reconciles evidence',async()=>{
 const router=createModelRouter({models:[{id:'synthetic',kinds:['fields','tables'],estimatedMicros:1,invoke:async({kind})=>kind==='fields'?[field]:[]}],routes:{fields:['synthetic'],tables:['synthetic']},reserve:()=>true,maxCalls:4});
 const agents=createExtractionSpecialists({invoke:router.invoke,reserveModelCall:()=>true});
 const workflow=createDocumentAgentWorkflow({...base,pages:[page(2),page(1)],agents,router});
 const result=await workflow.start();
 assert.equal(result.status,'completed');
 assert.equal(result.budget.calls,4);
 assert.equal(result.summary.fields.length,1);
 assert.deepEqual(result.summary.fields[0].sources.map(s=>s.pageNumber),[1,2]);
 await assert.rejects(workflow.start(),/single use/);
});
test('bounded recheck repairs evidence and preserves original value',async()=>{
 const router=createModelRouter({models:[{id:'synthetic',kinds:['fields','tables','targeted-recheck'],estimatedMicros:1,invoke:async({kind})=>kind==='fields'?[{...field,evidence:'missing'}]:kind==='tables'?[]:field}],routes:{fields:['synthetic'],tables:['synthetic'],'targeted-recheck':['synthetic']},reserve:()=>true,maxCalls:3});
 const agents=createExtractionSpecialists({invoke:router.invoke,reserveModelCall:()=>true});
 const recheck=createTargetedRecheckAgent({invoke:router.invoke,reserveModelCall:()=>true});
 const result=await createDocumentAgentWorkflow({...base,pages:[page(1)],agents,router,recheck,maxRechecks:1}).start();
 assert.equal(result.status,'completed');
 assert.equal(result.pages[0].result.fields[0].evidence,'Invoice 123');
 assert.equal(result.budget.calls,3);
});
test('unknown document remains in review and optional visual stages are disabled by default',async()=>{
 const result=await createDocumentAgentWorkflow({...base,pages:[page(1,'')],agents:{fields:async()=>[],layout:async()=>{throw new Error('unexpected');}},router:{snapshot:()=>({calls:0})}}).start();
 assert.equal(result.status,'needs_review');
 assert.deepEqual(result.pages[0].layout,[]);
 assert.ok(result.pages[0].issues.includes('classification_needs_review'));
});
