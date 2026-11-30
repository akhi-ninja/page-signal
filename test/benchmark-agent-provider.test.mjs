import test from 'node:test';
import assert from 'node:assert/strict';
import {createBenchmarkAgentProvider} from '../benchmark/agent-provider.mjs';
const page={text:'synthetic',image:'data:image/jpeg;base64,YQ=='};
test('specialist requests use strict schema and no provider storage',async()=>{
 const provider=createBenchmarkAgentProvider({apiKey:'synthetic',model:'gpt-4.1-mini',fetchImpl:async(url,init)=>{
  assert.equal(url,'https://api.openai.com/v1/responses');
  const body=JSON.parse(init.body);
  assert.equal(body.store,false);
  assert.equal(body.text.format.strict,true);
  assert.equal(body.max_output_tokens,14000);
  return Response.json({status:'completed',output:[{content:[{type:'output_text',text:'{"items":[]}'}]}]});
 }});
 assert.deepEqual(await provider({kind:'fields',instructions:'Extract fields',page}),[]);
 await assert.rejects(provider({kind:'unknown',page}),/Unsupported/);
});
test('provider failures do not retry or expose response body',async()=>{
 let calls=0;
 const provider=createBenchmarkAgentProvider({apiKey:'synthetic',model:'gpt-4.1-mini',fetchImpl:async()=>{calls++;return new Response('private',{status:429});}});
 await assert.rejects(provider({kind:'tables',instructions:'Extract tables',page}),{status:429,message:'Specialist provider rejected request'});
 assert.equal(calls,1);
});
