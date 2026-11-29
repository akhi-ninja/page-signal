import test from 'node:test';
import assert from 'node:assert/strict';
import {createExtractionSpecialists} from '../extensions/agents/index.mjs';
const page={text:'Invoice 123',image:'data:image/jpeg;base64,YQ=='};
test('specialists preserve evidence and reserve separate calls',async()=>{
 const calls=[];
 const field={label:'Invoice',section:null,value:'123',evidence:'Invoice 123',state:'filled'};
 const table={columns:['Item'],rows:[['Rice']],rowEvidence:['Rice']};
 const agents=createExtractionSpecialists({reserveModelCall:({kind})=>{calls.push(kind);return true;},invoke:async({kind,instructions})=>{assert.match(instructions,/untrusted data/);return kind==='fields'?[field]:[table];}});
 assert.deepEqual(await agents.fields(page),[field]);
 assert.deepEqual(await agents.tables(page),[table]);
 assert.deepEqual(calls,['fields','tables']);
});
test('reject invalid output and denied quota',async()=>{
 const agents=createExtractionSpecialists({reserveModelCall:()=>true,invoke:async()=>[{columns:['a'],rows:[['a','b']],rowEvidence:[null]}]});
 await assert.rejects(agents.tables(page),/Invalid table/);
 await assert.rejects(agents.fields(page),/Invalid field/);
 const denied=createExtractionSpecialists({reserveModelCall:()=>false,invoke:async()=>{throw new Error('unexpected invocation');}});
 await assert.rejects(denied.fields(page),/budget/);
});
