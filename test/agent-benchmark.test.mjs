import test from 'node:test';
import assert from 'node:assert/strict';
import {scoreSuite} from '../benchmark/scorer.mjs';
import {compareAgentEngines,summarizeAgentMeasurements} from '../benchmark/agent-comparison.mjs';
const expected={document_type:'invoice',form_number:null,fields:[{label:'Total',section:null,value:'10',state:'filled',evidence:'Total 10'}],tables:[]};
const manifest={fixtures:[{id:'a',category:'invoice',quality:'clean',text:'Total 10',expected}]};
const report=(engine,value=expected)=>({...scoreSuite(manifest,{a:value}),run:{engine,manifestVersion:4,manifestSha256:'same',fixtureInputsSha256:'same-input'}});
test('three-engine comparison calculates F1 and detects regression',()=>{
 const reports={pipeline:report('pipeline'),langgraph:report('langgraph'),agents:report('agents')};
 assert.equal(compareAgentEngines(reports).engines.agents.metrics.fieldF1,1);
 reports.agents=report('agents',{...expected,fields:[{...expected.fields[0],value:'20'}]});
 assert.equal(compareAgentEngines(reports).status,'needs_review');
 reports.agents.run.fixtureInputsSha256='different';
 assert.throws(()=>compareAgentEngines(reports),/identical/);
});
test('measurement coverage is explicit and missing cost is not zero',()=>{
 const summary=summarizeAgentMeasurements([{id:'a',success:true,durationMs:12,modelCalls:1,estimatedMicros:5,needsReview:true}],['a','b']);
 assert.equal(summary.missing,1);
 assert.equal(summary.latency.p95Ms,12);
 assert.equal(summary.estimatedMicros.total,null);
 assert.equal(summary.reviewMinutes.total,null);
 assert.equal(summary.review.required,1);
 assert.throws(()=>summarizeAgentMeasurements([{id:'x',success:true}],['a']),/Invalid measurement/);
});
