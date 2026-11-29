import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyDocument,createRoutedExtractionAdapter} from '../extensions/agents/index.mjs';
import {createPageWorkflow,workflowConfig} from '../extensions/orchestrator/index.mjs';
const page=text=>({text,image:'data:image/jpeg;base64,YQ=='});
test('classification is conservative',()=>{
 assert.equal(classifyDocument('Invoice 123').kind,'invoice');
 for(const text of ['', 'Invoice\nPurchase Order','random text'])assert.equal(classifyDocument(text).kind,'unknown');
});
test('specialist selection, fallback and quota',async()=>{
 let reservations=0;
 const adapter=createRoutedExtractionAdapter({extractPage:async()=> 'general',specialists:{invoice:async()=> 'specialist'},reserveModelCall:()=>++reservations<=2});
 assert.equal(await adapter(page('Invoice')),'specialist');
 assert.equal(await adapter(page('')),'general');
 await assert.rejects(adapter(page('Invoice')),/budget/);
});
test('routed adapter works inside existing LangGraph workflow',async()=>{
 const result={document_type:'invoice',classification_status:'identified',fields:[],tables:[],review_notes:[]};
 const adapter=createRoutedExtractionAdapter({extractPage:async()=>{throw new Error('unexpected fallback');},specialists:{invoice:async()=>result},reserveModelCall:()=>true});
 const workflow=createPageWorkflow({page:page('Invoice'),extractPage:adapter});
 const state=await workflow.start(workflowConfig({tenantId:'synthetic',documentId:'routing-test'}));
 assert.deepEqual(state.result,result);
 assert.equal(state.status,'completed');
});
