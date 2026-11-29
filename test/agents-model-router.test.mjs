import test from 'node:test';
import assert from 'node:assert/strict';
import {createModelRouter,createExtractionSpecialists} from '../extensions/agents/index.mjs';
const request={kind:'fields',instructions:'secret prompt',page:{text:'private document',image:'data:image/jpeg;base64,YQ=='}};
const model=(id,estimatedMicros,invoke=async()=>[])=>({id,estimatedMicros,kinds:['fields'],invoke});
test('ordered routing selects affordable model and emits metadata only',async()=>{
 const events=[];
 const router=createModelRouter({models:[model('large',100),model('small',10)],routes:{fields:['large','small']},maxEstimatedMicros:20,reserve:()=>true,onEvent:e=>events.push(e)});
 const agents=createExtractionSpecialists({invoke:router.invoke,reserveModelCall:()=>true});
 assert.deepEqual(await agents.fields(request.page),[]);
 assert.equal(events[0].modelId,'small');
 assert.equal(events[0].status,'completed');
 assert.deepEqual(Object.keys(events[0]).sort(),['durationMs','estimatedMicros','kind','modelId','status']);
 assert.equal(router.snapshot().estimatedMicros,10);
});
test('concurrent requests cannot exceed local budget',async()=>{
 const router=createModelRouter({models:[model('small',10)],routes:{fields:['small']},maxCalls:1,reserve:async()=>true});
 const results=await Promise.allSettled([router.invoke(request),router.invoke(request)]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 assert.equal(router.snapshot().calls,1);
});
test('quota denial and provider failure do not retry or refund',async()=>{
 let calls=0;
 const models=[model('first',10,async()=>{calls++;throw new Error('provider failed');}),model('second',1,async()=>{calls++;return [];})];
 const routes={fields:['first','second']};
 const denied=createModelRouter({models,routes,reserve:()=>false});
 await assert.rejects(denied.invoke(request),/quota denied/);
 assert.equal(calls,0);
 assert.equal(denied.snapshot().calls,1);
 const router=createModelRouter({models,routes,reserve:()=>true,onEvent:()=>{throw new Error('sink failed');}});
 await assert.rejects(router.invoke(request),/provider failed/);
 assert.equal(calls,1);
 assert.equal(router.snapshot().estimatedMicros,10);
});
test('invalid route and pre-aborted requests fail closed',async()=>{
 assert.throws(()=>createModelRouter({models:[model('small',1)],routes:{tables:['small']},reserve:()=>true}),/Invalid model route/);
 const router=createModelRouter({models:[model('small',1)],routes:{fields:['small']},reserve:()=>true});
 const controller=new AbortController();controller.abort();
 await assert.rejects(router.invoke({...request,signal:controller.signal}));
 assert.equal(router.snapshot().calls,0);
});
