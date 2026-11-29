import {createAgentRegistry,createSupervisor} from './index.mjs';

const headings = [
 ['invoice',/^(?:tax )?invoice\b/i],
 ['purchase-order',/^purchase order\b/i],
 ['bank-statement',/^(?:bank |account )statement\b/i],
 ['loss-run',/^loss runs?\b/i],
 ['acord',/^acord\s+\d+\b/i]
];
// Routing hints only; never authoritative document classification.
export function classifyDocument(text) {
 if(typeof text!=='string'||text.length>20000)throw new Error('Invalid page text');
 const lines=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).slice(0,8);
 const matches=headings.filter(([,pattern])=>lines.some(line=>pattern.test(line))).map(([name])=>name);
 return {kind:matches.length===1?matches[0]:'unknown',status:matches.length===1?'hint':'needs_review'};
}
export function createRoutedExtractionAdapter({extractPage,specialists={},reserveModelCall,timeoutMs=120000}) {
 if(typeof extractPage!=='function'||typeof reserveModelCall!=='function')throw new Error('Extraction and quota adapters required');
 const routes=new Map();
 for(const [kind,fn] of Object.entries(specialists)){
  if(!headings.some(([name])=>name===kind)||typeof fn!=='function')throw new Error('Invalid specialist');
  routes.set(kind,fn);
 }
 const registry=createAgentRegistry();
 registry.register({name:'classify',execute:({input})=>{
  if(typeof input?.image!=='string'||input.image.length>3800000||!/^data:image\/jpeg;base64,[a-z0-9+/]+=*$/i.test(input.image))throw new Error('Invalid rendered page');
  return classifyDocument(input.text);
 }});
 registry.register({name:'extract',execute:async({input,outputs,signal})=>{
  const classification=outputs.classify;
  const specialist=routes.get(classification.kind);
  if(!await reserveModelCall({signal}))throw new Error('Model budget denied');
  signal.throwIfAborted();
  return (specialist??extractPage)(input,{signal,classification});
 }});
 const run=createSupervisor({registry,maxSteps:2,timeoutMs});
 return async (page,{signal}={})=>(await run({input:page,plan:['classify','extract'],signal})).extract;
}
