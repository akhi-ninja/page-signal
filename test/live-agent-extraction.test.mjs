import test from 'node:test';
import assert from 'node:assert/strict';
import {liveAgentExtraction} from '../lib/live-agent-extraction.mjs';
const page={image:'data:image/jpeg;base64,YQ==',text:'INVOICE\nTotal: 45'};
test('disabled live mode never calls provider',async()=>{
 await assert.rejects(liveAgentExtraction(page,{}, {fetchImpl:()=>assert.fail('unexpected provider call')}),{status:503});
});
test('live mode uses bounded calls and respects extra quota',async()=>{
 let calls=0;
 const result=await liveAgentExtraction(page,{PAGESIGNAL_LIVE_AGENTS:'true',OPENAI_API_KEY:'test'},{reserveAdditional:async()=>false,fetchImpl:async()=>{
  calls++;
  return Response.json({status:'completed',model:'gpt-4.1-mini',usage:{input_tokens:10,output_tokens:10},output:[{content:[{type:'output_text',text:JSON.stringify({items:[{label:'Total',section:null,value:'45',state:'filled',evidence:'Total: 45'}]})}]}]});
 }});
 assert.equal(calls,1);
 assert.equal(result.usage.requests,1);
 assert.ok(result.issues.includes('tables_failed'));
});
