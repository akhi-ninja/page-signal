import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createWorkflowRegistry,validateWorkflow} from '../extensions/orchestrator/workflow-definition.mjs';
const registry=()=>createWorkflowRegistry().register('input',{execute:async x=>x}).register('transform',{validate:c=>typeof c.field==='string'?[]:['field'],execute:async x=>x});
const graph=()=>({schemaVersion:1,nodes:[{id:'start',type:'input',config:{}},{id:'map',type:'transform',config:{field:'name'}}],edges:[{source:'start',target:'map'}]});
test('workflow validation produces deterministic dependency order without executing nodes',()=>{
 const result=validateWorkflow(graph(),registry());
 assert.deepEqual(result,{valid:true,issues:[],order:['start','map']});
});
test('workflow rejects unknown types, invalid config, duplicate nodes and edges',()=>{
 for(const mutate of [g=>g.nodes[1].type='unknown',g=>g.nodes[1].config={},g=>g.nodes.push(g.nodes[0]),g=>g.edges.push(g.edges[0]),g=>g.edges[0].target='missing']){
  const g=graph();mutate(g);const result=validateWorkflow(g,registry());assert.equal(result.valid,false);assert.deepEqual(result.order,[]);
 }
});
test('workflow rejects cycles, multiple entries and oversized graphs',()=>{
 const g=graph();g.edges.push({source:'map',target:'start'});assert.ok(validateWorkflow(g,registry()).issues.some(x=>x.code==='cycle_detected'));
 const disconnected=graph();disconnected.edges=[];assert.equal(validateWorkflow(disconnected,registry()).valid,false);
 const large=graph();large.nodes=Array.from({length:101},(_,i)=>({id:'n'+i,type:'input',config:{}}));assert.equal(validateWorkflow(large,registry()).valid,false);
});
test('registry rejects duplicate and non-callable handlers',()=>{
 const r=registry();assert.throws(()=>r.register('input',{execute:()=>{}}));assert.throws(()=>r.register('other',{}));
 assert.deepEqual(r.list(),['input','transform']);
});
