import {createWorkflowService,WorkflowConflict} from '../../platform/enterprise/workflow-store.mjs';
import {randomUUID} from 'node:crypto';
const definition={id:'insurance-handoff',version:'1',initialState:'received',transitions:[{from:'received',event:'validate',to:'validated'},{from:'validated',event:'delivery_failed',to:'retry_pending'},{from:'retry_pending',event:'retry',to:'review_pending'}]};
export function createInsuranceWorkflowHandler({repository,tenantId,actorId}){
 if(!repository||typeof tenantId!=='string'||!tenantId.trim()||typeof actorId!=='string'||!actorId.trim())throw TypeError('Explicit repository and principal required');
 const service=createWorkflowService({repository,resolveDefinition:()=>definition,authorize:i=>i.tenantId===tenantId&&i.actorId===actorId});
 return async body=>{
 try{
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!['operation','instanceId','event','eventId','expectedRevision','occurredAt'].includes(k)))return {status:400,body:{error:'invalid_input'}};
 if(body.operation==='start'){const instance=await service.start({tenantId,actorId,id:randomUUID(),definitionId:definition.id,definitionVersion:definition.version});return {status:201,body:{instance}}}
 if(typeof body.instanceId!=='string'||!/^[0-9a-f-]{36}$/i.test(body.instanceId))return {status:400,body:{error:'invalid_instance'}};
 if(body.operation==='read'){const instance=await repository.get(tenantId,body.instanceId);return instance?{status:200,body:{instance,audit:await repository.listAudit(tenantId,body.instanceId)}}:{status:404,body:{error:'not_found'}}}
 if(body.operation!=='transition'||!['validate','delivery_failed','retry'].includes(body.event)||typeof body.eventId!=='string'||!/^[0-9a-f-]{36}$/i.test(body.eventId)||typeof body.occurredAt!=='string'||body.occurredAt.length>40||!Number.isFinite(Date.parse(body.occurredAt))||!Number.isSafeInteger(body.expectedRevision)||body.expectedRevision<0)return {status:400,body:{error:'invalid_transition'}};
 const instance=await repository.get(tenantId,body.instanceId);if(!instance)return {status:404,body:{error:'not_found'}};
 const result=await service.apply({tenantId,actorId,instanceId:body.instanceId,event:body.event,eventId:body.eventId,expectedRevision:body.expectedRevision,occurredAt:body.occurredAt});return {status:200,body:result};
 }catch(e){if(e instanceof WorkflowConflict)return {status:409,body:{error:'workflow_conflict'}};if(e instanceof TypeError)return {status:400,body:{error:'invalid_input'}};return {status:503,body:{error:'workflow_unavailable'}}}
 };
}
