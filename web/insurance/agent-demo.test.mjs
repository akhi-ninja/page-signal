import test from 'node:test';
import assert from 'node:assert/strict';
import {executeDemo} from './agent-demo.mjs';
for(const [budget,expected,cost,models] of [[9000,'needs_review',7000,['synthetic-specialist','synthetic-economy']],[4000,'needs_review',4000,['synthetic-economy','synthetic-economy']],[0,'blocked',0,[]]])test('agent budget '+budget,async()=>{const r=await executeDemo(budget);assert.equal(r.status,expected);assert.equal(r.budget.estimatedMicros,cost);assert.deepEqual(r.events.filter(e=>e.stage==='model').map(e=>e.modelId),models);if(expected==='needs_review')assert.deepEqual(r.outputs.validate,{evidenceSupported:true,balanced:true,status:'needs_review'});});
