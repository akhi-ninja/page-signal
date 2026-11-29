// Trusted, application-owned agents only. No automatic tool execution.
export function createAgentRegistry() {
 const agents = new Map();
 return Object.freeze({
  register(agent) {
   if (!agent || typeof agent.name !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/.test(agent.name) || typeof agent.execute !== 'function' || agents.has(agent.name)) throw new Error('Invalid or duplicate agent');
   agents.set(agent.name,Object.freeze({name:agent.name,execute:agent.execute}));
  },
  get(name) { return agents.get(name); },
  list() { return [...agents.keys()]; }
 });
}
export function createSupervisor({registry,maxSteps=8,timeoutMs=30000}) {
 if (!Number.isInteger(maxSteps)||maxSteps<1||maxSteps>32||!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>120000) throw new Error('Invalid execution limits');
 return async function run({input,plan,signal}) {
  if (!Array.isArray(plan)||plan.length>maxSteps||new Set(plan).size!==plan.length) throw new Error('Invalid execution plan');
  const agents=plan.map(name=>{const agent=registry.get(name);if(!agent)throw new Error('Unknown agent: '+name);return agent;});
  const outputs=Object.create(null);
  const deadline=AbortSignal.timeout(timeoutMs);
  const active=signal?AbortSignal.any([signal,deadline]):deadline;
  for(const agent of agents){
   active.throwIfAborted();
   let abort;
   try {
    const cancellation=new Promise((_,reject)=>{abort=()=>reject(active.reason);active.addEventListener('abort',abort,{once:true});if(active.aborted)abort();});
    outputs[agent.name]=structuredClone(await Promise.race([cancellation,Promise.resolve().then(()=>{active.throwIfAborted();return agent.execute({input:structuredClone(input),outputs:structuredClone(outputs),signal:active});})]));
   } finally {if(abort)active.removeEventListener('abort',abort);}
  }
  return outputs;
 };
}
// Adapter for the existing createPageWorkflow({extractPage}) contract.
export function createDocumentExtractionAdapter({extractPage,reserveModelCall}) {
 if(typeof extractPage!=='function'||typeof reserveModelCall!=='function')throw new Error('Extraction and quota adapters required');
 const registry=createAgentRegistry();
 registry.register({name:'quality',execute:({input})=>{
  if(typeof input?.text!=='string'||input.text.length>20000||typeof input.image!=='string'||input.image.length>3800000||!/^data:image\/jpeg;base64,[a-z0-9+/]+=*$/i.test(input.image))throw new Error('Invalid rendered page');
  return {hasText:input.text.trim().length>0};
 }});
 registry.register({name:'extract',execute:async({input,signal})=>{
  if(!await reserveModelCall({signal}))throw new Error('Model budget denied');
  signal.throwIfAborted();
  return extractPage(input,{signal});
 }});
 const run=createSupervisor({registry,maxSteps:2,timeoutMs:120000});
 return async page=>(await run({input:page,plan:['quality','extract']})).extract;
}

export {classifyDocument,createRoutedExtractionAdapter} from './document-routing.mjs';

export {createExtractionSpecialists} from './extraction-specialists.mjs';

export {createVisualAgents,verifyFieldEvidence,validateDocumentOutput} from './document-review.mjs';

export {reconcileDocumentPages} from './multi-page.mjs';
export {createTargetedRecheckAgent} from './targeted-recheck.mjs';

export {createModelRouter} from './model-router.mjs';
