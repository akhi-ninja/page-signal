import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcileDocumentPages,createTargetedRecheckAgent} from '../extensions/agents/index.mjs';

const page=(pageNumber,value,{documentId='invoice-a',evidence='Total: '+value,text='Total: '+value,state='filled'}={})=>({
 pageNumber,documentId,text,
 result:{document_type:'invoice',fields:[
  {section:null,label:'Total',value,evidence,state}
 ],tables:[]}
});
const image='data:image/jpeg;base64,YQ==';

test('multi-page reconciliation resolves only identical, literally supported values',()=>{
 const result=reconcileDocumentPages([page(1,'$125'),page(2,'$125')]);
 assert.equal(result.status,'checks_passed');
 assert.equal(result.fields.length,1);
 assert.equal(result.fields[0].value,'$125');
 assert.equal(result.fields[0].status,'literal_match');
 assert.deepEqual(result.fields[0].sources.map(s=>s.pageNumber),[1,2]);
});

test('conflicting values never become a chosen value',()=>{
 const result=reconcileDocumentPages([page(1,'$125'),page(2,'$150')]);
 assert.equal(result.status,'needs_review');
 assert.equal(result.fields[0].status,'conflict');
 assert.equal(result.fields[0].value,null);
 assert.ok(result.issues.some(i=>i.code==='field_conflict'));
});

test('missing document boundaries disable cross-page reconciliation',()=>{
 const a=page(1,'$125'),b=page(2,'$150');
 delete a.documentId;
 delete b.documentId;
 const result=reconcileDocumentPages([a,b]);
 assert.equal(result.fields.length,2);
 assert.equal(result.fields.some(f=>f.status==='conflict'),false);
 assert.ok(result.issues.some(i=>i.code==='cross_page_join_disabled'));
});

test('independent document IDs and document types are not mixed',()=>{
 const a=page(1,'$125');
 const b=page(2,'$150',{documentId:'invoice-b'});
 const c=page(3,'$125');
 c.result.document_type='purchase_order';
 const summary=reconcileDocumentPages([a,b,c]);
 assert.equal(summary.fields.length,3);
 assert.ok(summary.issues.some(i=>i.code==='mixed_document_types'));
 assert.equal(summary.status,'needs_review');
});

test('evidence gaps and incomplete fields remain in review',()=>{
 const a=page(1,'$125',{evidence:'Not a source quote'});
 const result=reconcileDocumentPages([a,page(2,'$125')]);
 assert.equal(result.status,'needs_review');
 assert.equal(result.fields[0].value,null);
 const blank=page(1,null,{text:'Total:',evidence:null,state:'blank'});
 assert.equal(reconcileDocumentPages([blank]).fields[0].status,'needs_review');
});

test('tables remain page anchored; rows are never joined',()=>{
 const a=page(1,'$125'),b=page(2,'$125');
 a.text+=' Item Rice';
 b.text+=' Item Beans';
 a.result.tables=[{columns:['Item'],rows:[['Rice']],rowEvidence:['Item Rice']}];
 b.result.tables=[{columns:['Item'],rows:[['Beans']],rowEvidence:['Item Beans']}];
 const result=reconcileDocumentPages([a,b]);
 assert.equal(result.tables.length,2);
 assert.deepEqual(result.tables.map(t=>t.rows),[[['Rice']],[['Beans']]]);
 assert.equal(result.tables.every(t=>t.status==='literal_match'),true);
});

test('reject duplicate pages and bound total work',()=>{
 assert.throws(()=>reconcileDocumentPages([page(1,'1'),page(1,'2')]),/Invalid page/);
 assert.throws(()=>reconcileDocumentPages([page(1,'1'),page(2,'2')],{maxPages:1}),/Invalid pages/);
 assert.throws(()=>reconcileDocumentPages(Array.from({length:33},(_,i)=>page(i+1,'1'))),/Invalid pages/);
});

test('targeted recheck repairs only same-value evidence, without mutating the original',async()=>{
 const original={document_type:'invoice',fields:[
  {label:'Invoice',section:null,value:'123',evidence:'incorrect',state:'filled'}
 ],tables:[]};
 const p={text:'Invoice: 123',image};
 let calls=0;
 const recheck=createTargetedRecheckAgent({
  reserveModelCall:()=>true,
  invoke:async()=>{calls++;return {label:'Invoice',section:null,value:'123',evidence:'Invoice: 123',state:'filled'};}
 });
 const response=await recheck({page:p,result:original,fieldIndex:0});
 assert.equal(response.status,'evidence_repaired');
 assert.equal(response.attempts,1);
 assert.equal(response.result.fields[0].evidence,'Invoice: 123');
 assert.equal(original.fields[0].evidence,'incorrect');
 assert.equal(calls,1);
});

test('rechecked changed values require human review and never auto-replace',async()=>{
 const original={fields:[
  {label:'Invoice',section:null,value:'123',evidence:'not supported',state:'filled'}
 ],tables:[]};
 const recheck=createTargetedRecheckAgent({
  reserveModelCall:()=>true,
  invoke:async()=>({label:'Invoice',section:null,value:'456',evidence:'Invoice: 456',state:'filled'})
 });
 const response=await recheck({page:{text:'Invoice: 456',image},result:original,fieldIndex:0});
 assert.equal(response.status,'proposal_requires_review');
 assert.equal(response.result.fields[0].value,'123');
 assert.equal(response.proposal.value,'456');
});

test('illegible values stay unchanged until human review',async()=>{
 const original={fields:[{label:'Invoice',section:null,value:null,evidence:null,state:'illegible'}],tables:[]};
 const recheck=createTargetedRecheckAgent({
  reserveModelCall:()=>true,
  invoke:async()=>({label:'Invoice',section:null,value:'123',evidence:'Invoice: 123',state:'filled'})
 });
 const response=await recheck({page:{text:'Invoice: 123',image},result:original,fieldIndex:0});
 assert.equal(response.status,'proposal_requires_review');
 assert.equal(response.result.fields[0].value,null);
});

test('no paid calls for supported values, blank fields or invalid targets',async()=>{
 let calls=0;
 const recheck=createTargetedRecheckAgent({
  reserveModelCall:()=>{calls++;return true;},
  invoke:async()=>{throw new Error('unexpected provider call');}
 });
 const good={fields:[{label:'Invoice',section:null,value:'123',evidence:'Invoice: 123',state:'filled'}],tables:[]};
 const blank={fields:[{label:'Invoice',section:null,value:null,evidence:null,state:'blank'}],tables:[]};
 const p={text:'Invoice: 123',image};
 assert.equal((await recheck({page:p,result:good,fieldIndex:0})).status,'skipped');
 assert.equal((await recheck({page:p,result:blank,fieldIndex:0})).status,'skipped');
 assert.equal(calls,0);
 await assert.rejects(recheck({page:p,result:good,fieldIndex:5}),/Invalid targeted/);
});

test('reject unsupported proposals, enforce budget and respect cancellation',async()=>{
 const result={fields:[{label:'Invoice',section:null,value:'123',evidence:'missing',state:'filled'}],tables:[]};
 const p={text:'Invoice: 123',image};
 const invalid=createTargetedRecheckAgent({
  reserveModelCall:()=>true,
  invoke:async()=>({label:'Invoice',section:null,value:'999',evidence:'Invoice: 999',state:'filled'})
 });
 assert.equal((await invalid({page:p,result,fieldIndex:0})).status,'rejected');
 const denied=createTargetedRecheckAgent({
  reserveModelCall:()=>false,
  invoke:async()=>{throw new Error('unexpected provider call');}
 });
 await assert.rejects(denied({page:p,result,fieldIndex:0}),/budget/);
 let calls=0;
 const aborted=new AbortController();aborted.abort();
 const recheck=createTargetedRecheckAgent({
  reserveModelCall:()=>{calls++;return true;},
  invoke:async()=>{throw new Error('unexpected provider call');}
 });
 await assert.rejects(recheck({page:p,result,fieldIndex:0,signal:aborted.signal}));
 assert.equal(calls,0);
});
