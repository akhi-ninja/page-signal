import {transitionWorkflow} from './orchestration.mjs';
const str=v=>{if(typeof v!=='string'||!v.trim())throw new TypeError('Identifier required');return v;};
const key=(...v)=>JSON.stringify(v.map(str));
export class WorkflowConflict extends Error {constructor(message){super(message);this.name='WorkflowConflict';}}
export function createMemoryWorkflowRepository(){
 const instances=new Map(),events=new Map(),audits=new Map();
 return {
 async create(tenantId,instance){const k=key(tenantId,instance.id);if(instances.has(k))throw new WorkflowConflict('Instance exists');instances.set(k,structuredClone(instance));},
 async get(tenantId,id){return structuredClone(instances.get(key(tenantId,id))??null);},
 async findEvent(tenantId,eventId){return structuredClone(events.get(key(tenantId,eventId))??null);},
 async commit({tenantId,expectedRevision,request,result}){
 const k=key(tenantId,result.instance.id),e=key(tenantId,result.audit.id);
 const prior=events.get(e);if(prior){if(prior.request!==request)throw new WorkflowConflict('Event ID reused');return structuredClone(prior.result);}
 if(instances.get(k)?.revision!==expectedRevision)throw new WorkflowConflict('Revision mismatch');
 const stored=structuredClone(result);instances.set(k,stored.instance);events.set(e,{request,result:stored});audits.set(k,[...(audits.get(k)??[]),stored.audit]);return structuredClone(stored);
 },
 async listAudit(tenantId,id){return structuredClone(audits.get(key(tenantId,id))??[]);}
 };
}
export function createWorkflowService({repository,resolveDefinition,authorize}){
 if(!repository||typeof resolveDefinition!=='function'||typeof authorize!=='function')throw new TypeError('Repository, definition resolver and authorization required');
 async function permit(input){if(await authorize(input)!==true)throw new Error('Forbidden');}
 return {
 async start({tenantId,id,definitionId,definitionVersion,actorId}){
 for(const v of [tenantId,id,definitionId,definitionVersion,actorId])str(v);
 await permit({tenantId,actorId,action:'start',instanceId:id,definitionId,definitionVersion});
 const d=await resolveDefinition({tenantId,id:definitionId,version:definitionVersion});
 if(d?.id!==definitionId||d.version!==definitionVersion)throw new Error('Unknown definition');
 const instance={id,definitionId,definitionVersion,state:str(d.initialState),revision:0};
 await repository.create(tenantId,instance);return structuredClone(instance);
 },
 async apply({tenantId,instanceId,event,actorId,eventId,occurredAt,expectedRevision}){
 for(const v of [tenantId,instanceId,event,actorId,eventId,occurredAt])str(v);
 if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0)throw new TypeError('Invalid revision');
 await permit({tenantId,actorId,action:'transition',instanceId,event});
 const request=JSON.stringify([instanceId,event,actorId,occurredAt,expectedRevision]);
 const prior=await repository.findEvent(tenantId,eventId);
 if(prior){if(prior.request!==request)throw new WorkflowConflict('Event ID reused');return prior.result;}
 const instance=await repository.get(tenantId,instanceId);
 if(!instance||instance.revision!==expectedRevision){
 const replay=await repository.findEvent(tenantId,eventId);
 if(replay){if(replay.request!==request)throw new WorkflowConflict('Event ID reused');return replay.result;}
 throw new WorkflowConflict('Missing instance or revision mismatch');
 }
 const definition=await resolveDefinition({tenantId,id:instance.definitionId,version:instance.definitionVersion});
 const result=transitionWorkflow({instance,definition,event,actorId,eventId,occurredAt});
 return repository.commit({tenantId,expectedRevision,request,result});
 }
 };
}
