import {compareReports} from './comparison.mjs';
const engines=['pipeline','langgraph','agents'];
const finite=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
const percentile=(values,p)=>values.length?values[Math.ceil(values.length*p)-1]:null;
export function compareAgentEngines(reports,{maxDrop=0}={}){
 const baseline=reports?.pipeline;
 const results={};
 for(const engine of engines){
  const report=reports?.[engine];
  if(!report||report.run?.engine!==engine)throw new Error('Missing or mislabeled engine: '+engine);
  const comparison=compareReports(baseline,report,{maxDrop});
  const metrics=report.groups.all.metrics;
  const p=metrics.fieldPrecision,r=metrics.fieldRecall;
  const f1=p===null||r===null?null:p+r===0?0:2*p*r/(p+r);
  results[engine]={metrics:{...metrics,fieldF1:f1},missingPages:report.pages.filter(p=>p.missing).length,comparison};
 }
 return {schemaVersion:1,engines:results,status:Object.values(results).some(r=>r.missingPages||r.comparison.status==='regressed')?'needs_review':'no_observed_regression',note:'Offline comparison of supplied reports; no proof of prediction provenance or production accuracy.'};
}
// Use explicit per-page measurements, never infer cost or latency from missing records.
export function summarizeAgentMeasurements(records,fixtureIds){
 if(!Array.isArray(records)||!Array.isArray(fixtureIds)||!fixtureIds.length||new Set(fixtureIds).size!==fixtureIds.length)throw new Error('Invalid measurements');
 const ids=new Set(fixtureIds),seen=new Set();
 for(const row of records){
  if(!row||!ids.has(row.id)||seen.has(row.id)||typeof row.success!=='boolean')throw new Error('Invalid measurement row');
  seen.add(row.id);
  for(const key of ['durationMs','modelCalls','estimatedMicros','reviewMinutes'])if(row[key]!=null&&!finite(row[key]))throw new Error('Invalid measurement: '+key);
  if(row.modelCalls!=null&&!Number.isSafeInteger(row.modelCalls)||row.estimatedMicros!=null&&!Number.isSafeInteger(row.estimatedMicros)||row.needsReview!=null&&typeof row.needsReview!=='boolean')throw new Error('Invalid measurement type');
 }
 const successful=records.filter(r=>r.success);
 const times=successful.map(r=>r.durationMs).filter(finite).sort((a,b)=>a-b);
 const aggregate=key=>{const values=records.map(r=>r[key]).filter(finite);return {measured:values.length,total:values.length===fixtureIds.length?values.reduce((a,b)=>a+b,0):null};};
 const review=records.filter(r=>typeof r.needsReview==='boolean');
 return {expected:fixtureIds.length,recorded:records.length,successful:successful.length,failed:records.length-successful.length,missing:fixtureIds.length-records.length,latency:{measured:times.length,meanMs:times.length?times.reduce((a,b)=>a+b,0)/times.length:null,p50Ms:percentile(times,.5),p95Ms:percentile(times,.95)},modelCalls:aggregate('modelCalls'),estimatedMicros:aggregate('estimatedMicros'),reviewMinutes:aggregate('reviewMinutes'),review:{measured:review.length,required:review.filter(r=>r.needsReview).length}};
}
