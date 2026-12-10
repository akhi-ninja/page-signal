import {createOperatorAudit} from './operator-audit.mjs';
import {createOutboxDispatcher} from '../../platform/enterprise/outbox.mjs';
import {replayDeadEvent} from '../../platform/enterprise/outbox-replay.mjs';
export function createOutboxOperations({pool,tenantId,actorId,audit=createOperatorAudit({pool,tenantId,actorId})}){
 if(!pool?.query||!tenantId||!actorId)throw TypeError('Explicit pool and principal required');
 return async input=>{
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['operation','eventId','scenario','confirm'].includes(k)))return {status:400,body:{error:'invalid_input'}};
 try{
 if(input.operation==='audit')return {status:200,body:{events:await audit.list(),limit:100}};
 if(input.operation==='list'){
 const {rows}=await pool.query("SELECT event_id,attempts,created_at,available_at,published_at,dead_at,lease_until,CASE WHEN published_at IS NOT NULL THEN 'published' WHEN dead_at IS NOT NULL THEN 'dead' WHEN lease_until>now() THEN 'leased' WHEN available_at>now() THEN 'retry_wait' ELSE 'ready' END AS status FROM enterprise_workflow_outbox WHERE tenant_id=$1 ORDER BY created_at DESC,event_id LIMIT 100",[tenantId]);
 return {status:200,body:{events:rows,limit:100,simulation:true}};
 }
 if(input.confirm!==true)return {status:400,body:{error:'confirmation_required'}};
 if(input.operation==='dispatch'&&['success','failure'].includes(input.scenario)){
 const dispatcher=createOutboxDispatcher({pool,tenantId,maxAttempts:3,baseDelayMs:1000,deliver:async()=>{if(input.scenario==='failure')throw Error('Synthetic delivery failure')}});
 await audit.record('dispatch',null,'requested');const result=await dispatcher.runOnce();await audit.record('dispatch',result.eventId,result.status);return {status:200,body:{...result,simulation:true}};
 }
 if(input.operation==='replay'&&typeof input.eventId==='string'&&input.eventId.length<=128&&input.eventId.trim()){
 await audit.record('replay',input.eventId,'requested');const result=await replayDeadEvent({pool,tenantId,actorId,eventId:input.eventId,authorize:i=>i.tenantId===tenantId&&i.actorId===actorId});
 await audit.record('replay',input.eventId,result.replayed?'requeued':'rejected');return {status:result.replayed?200:409,body:{...result,simulation:true}};
 }
 return {status:400,body:{error:'invalid_operation'}};
 }catch{return {status:503,body:{error:'outbox_unavailable'}}}
 };
}
