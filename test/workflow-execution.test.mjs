import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createWorkflowRegistry} from '../extensions/orchestrator/workflow-definition.mjs';
import {executeWorkflow} from '../extensions/orchestrator/workflow-execution.mjs';
const graph={schemaVersion:1,nodes:[{id:'start',type:'input',config:{}},{id:'left',type:'map',config:{factor:2}},{id:'right',type:'map',config:{factor:3}},{id:'end',type:'sum',config:{}}],edges:[{source:'start',target:'left'},{source:'start',target:'right'},{source:'left',target:'end'},{source:'right',target:'end'}]};
const registry=()=>createWorkflowRegistry().register('input',{execute:({input})=>input}).register('map',{execute:({inputs,config})=>inputs.start*config.factor}).register('sum',{execute:({inputs})=>inputs.left+inputs.right});
test('fan-out and fan-in preserve parent outputs and execution order',async()=>{
 const result=await executeWorkflow(graph,registry(),{input:4,onEvent:e=>{e.status='tampered';}});
 assert.equal(result.status,'completed');assert.equal(result.outputs.end,20);
 assert.deepEqual(result.events.filter(e=>e.status==='completed').map(e=>e.nodeId),['start','left','right','end']);
});
test('step budget rejects before execution',async()=>{
 const result=await executeWorkflow(graph,registry(),{maxSteps:3});assert.equal(result.status,'invalid');assert.equal(result.events.length,0);
});
test('handler failure stops downstream nodes and hides exception details',async()=>{
 const r=createWorkflowRegistry().register('input',{execute:()=>{throw Error('secret');}}).register('map',{execute:()=>assert.fail()}).register('sum',{execute:()=>assert.fail()});
 const result=await executeWorkflow(graph,r);assert.equal(result.status,'failed');assert.equal(result.failedNode,'start');assert.ok(!JSON.stringify(result).includes('secret'));
});
test('pre-aborted execution invokes no handlers',async()=>{
 const result=await executeWorkflow(graph,registry(),{signal:AbortSignal.abort()});assert.equal(result.status,'cancelled');assert.equal(result.events.length,0);
});
test('deadline stops waiting for a cooperative handler',async()=>{
 const r=createWorkflowRegistry().register('input',{execute:({signal})=>new Promise(resolve=>{const timer=setTimeout(resolve,1000);signal.addEventListener('abort',()=>{clearTimeout(timer);resolve();},{once:true});})}).register('map',{execute:()=>assert.fail()}).register('sum',{execute:()=>assert.fail()});
 const result=await executeWorkflow(graph,r,{timeoutMs:20});assert.equal(result.status,'timed_out');assert.equal(result.failedNode,'start');
});
