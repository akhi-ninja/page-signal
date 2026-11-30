import {createAgentRegistry,createSupervisor} from './index.mjs';
const kinds=['fields','tables','layout','handwriting','targeted-recheck'];
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const id=s=>typeof s==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(s);
// Prices are caller-supplied integer microdollars per call ceilings, not provider quotes.
export function createModelRouter({models,routes,maxCalls=4,maxEstimatedMicros=100000,reserve,timeoutMs=45000,onEvent=()=>{}}){
 if(!Array.isArray(models)||!models.length||models.length>32||!integer(maxCalls)||maxCalls>100||!integer(maxEstimatedMicros)||typeof reserve!=='function'||typeof onEvent!=='function')throw new Error('Invalid router configuration');
 const catalog=new Map();
 for(const m of models){
  if(!id(m?.id)||catalog.has(m.id)||!integer(m.estimatedMicros)||typeof m.invoke!=='function'||!Array.isArray(m.kinds)||!m.kinds.length||!m.kinds.every(k=>kinds.includes(k)))throw new Error('Invalid model configuration');
  catalog.set(m.id,{...m,kinds:[...m.kinds]});
 }
 const policy=new Map();
 for(const [kind,ids] of Object.entries(routes??{})){
  if(!kinds.includes(kind)||!Array.isArray(ids)||!ids.length||ids.length>32||new Set(ids).size!==ids.length||!ids.every(i=>catalog.get(i)?.kinds.includes(kind)))throw new Error('Invalid model route');
  policy.set(kind,[...ids]);
 }
 let calls=0,estimatedMicros=0;
 const registry=createAgentRegistry();
 registry.register({name:'model-call',execute:async({input,signal})=>{
  const {kind,request}=input;
  const model=policy.get(kind)?.map(i=>catalog.get(i)).find(m=>calls<maxCalls&&m.estimatedMicros<=maxEstimatedMicros-estimatedMicros);
  if(!model)throw new Error('No eligible model within budget');
  // Reserve locally before awaiting external quota to avoid concurrent oversubscription.
  calls++;estimatedMicros+=model.estimatedMicros;
  const start=performance.now();
  let status='failed';
  try{
   if(!await reserve({kind,modelId:model.id,estimatedMicros:model.estimatedMicros,signal}))throw new Error('Model quota denied');
   signal.throwIfAborted();
   const output=await model.invoke({...request,kind,signal});
   signal.throwIfAborted();
   status='completed';
   return output;
  }finally{
   // No document text, prompts, values, errors or credentials in telemetry.
   try{Promise.resolve(onEvent(Object.freeze({kind,modelId:model.id,status,durationMs:Math.max(0,Math.round(performance.now()-start)),estimatedMicros:model.estimatedMicros}))).catch(()=>{});}catch{}
  }
 }});
 const run=createSupervisor({registry,maxSteps:1,timeoutMs});
 return Object.freeze({
  async invoke({signal,...request}){
   if(!kinds.includes(request.kind))throw new Error('Unsupported agent kind');
   return (await run({input:{kind:request.kind,request},plan:['model-call'],signal}))['model-call'];
  },
  snapshot:()=>({calls,estimatedMicros,maxCalls,maxEstimatedMicros})
 });
}
