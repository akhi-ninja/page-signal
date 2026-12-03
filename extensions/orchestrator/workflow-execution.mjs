import {validateWorkflow} from './workflow-definition.mjs';

// Trusted handlers only. Sequential DAG execution; no arbitrary code from definitions.
export async function executeWorkflow(definition,registry,{input=null,signal,timeoutMs=30000,maxSteps=100,onEvent=()=>{}}={}){
 if(!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>120000||!Number.isInteger(maxSteps)||maxSteps<1||maxSteps>100)throw new TypeError('invalid_execution_limits');
 const graph=structuredClone(definition);
 const validation=validateWorkflow(graph,registry);
 if(!validation.valid)return {status:'invalid',issues:validation.issues,events:[],outputs:{}};
 if(validation.order.length>maxSteps)return {status:'invalid',issues:[{code:'step_budget_exceeded',path:'nodes'}],events:[],outputs:{}};
 const deadline=AbortSignal.timeout(timeoutMs);
 const combined=signal?AbortSignal.any([signal,deadline]):deadline;
 const nodes=new Map(graph.nodes.map(n=>[n.id,n]));
 const handlers=new Map(graph.nodes.map(n=>[n.id,registry.get(n.type)]));
 const outputs=Object.create(null),events=[];
 const emit=(nodeId,status)=>{const event={nodeId,status};events.push(event);try{onEvent({...event});}catch{}};
 const abortStatus=()=>signal?.aborted?'cancelled':'timed_out';
 const initial=structuredClone(input);
 for(const id of validation.order){
  if(combined.aborted)return {status:abortStatus(),events,outputs};
  const node=nodes.get(id),parents=graph.edges.filter(e=>e.target===id).map(e=>e.source);
  const inputs=Object.fromEntries(parents.map(p=>[p,structuredClone(outputs[p])]));
  emit(id,'started');
  let listener;
  try{
   combined.throwIfAborted();
   const abort=new Promise((_,reject)=>{listener=()=>reject(combined.reason);combined.addEventListener('abort',listener,{once:true});if(combined.aborted)listener();});
   const task=Promise.resolve().then(()=>{combined.throwIfAborted();return handlers.get(id).execute({input:parents.length?undefined:structuredClone(initial),inputs,config:structuredClone(node.config),signal:combined});});
   const value=await Promise.race([task,abort]);
   combined.throwIfAborted();
   outputs[id]=structuredClone(value);
   emit(id,'completed');
  }catch{
   const status=combined.aborted?abortStatus():'failed';
   emit(id,status);
   return {status,failedNode:id,events,outputs};
  }finally{if(listener)combined.removeEventListener('abort',listener);}
 }
 return {status:'completed',events,outputs};
}
