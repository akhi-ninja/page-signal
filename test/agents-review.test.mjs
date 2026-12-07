import test from 'node:test';
import assert from 'node:assert/strict';
import {createVisualAgents,verifyFieldEvidence,validateDocumentOutput} from '../extensions/agents/index.mjs';
const page={text:'Invoice 123',image:'data:image/jpeg;base64,YQ=='};
test('visual agents preserve bounded regions and reserve quota',async()=>{
 const calls=[];
 const region={kind:'heading',box:[0,0,1,.2],text:'Invoice'};
 const handwriting={status:'illegible',box:[0,.2,1,.4],text:null};
 const agents=createVisualAgents({reserveModelCall:({kind})=>{calls.push(kind);return true;},invoke:async({kind})=>kind==='layout'?[region]:[handwriting]});
 assert.deepEqual(await agents.layout(page),[region]);
 assert.deepEqual(await agents.handwriting(page),[handwriting]);
 assert.deepEqual(calls,['layout','handwriting']);
});
test('invalid visual proposals and quota denial',async()=>{
 const agents=createVisualAgents({reserveModelCall:()=>true,invoke:async()=>[{kind:'heading',box:[0,0,2,1],text:null}]});
 await assert.rejects(agents.layout(page),/Invalid visual region/);
 const denied=createVisualAgents({reserveModelCall:()=>false,invoke:async()=>{throw new Error('unexpected call');}});
 await assert.rejects(denied.handwriting(page),/budget/);
});
test('evidence must contain value and occur in transcript',()=>{
 const field={label:'Invoice',section:null,value:'123',evidence:'Invoice 123',state:'filled'};
 assert.equal(verifyFieldEvidence([field],page.text)[0].status,'literal_match');
 assert.equal(verifyFieldEvidence([{...field,value:'999'}],page.text)[0].status,'needs_review');
 assert.equal(validateDocumentOutput({fields:[field],tables:[]},page.text).status,'checks_passed');
 assert.equal(validateDocumentOutput({fields:[field],tables:[]},'').status,'needs_review');
 assert.equal(validateDocumentOutput({fields:[field],tables:[{columns:['Item'],rows:[['Rice']],rowEvidence:['Invoice 123']}]},page.text).status,'needs_review');
});
