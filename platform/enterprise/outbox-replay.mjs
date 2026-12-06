export async function replayDeadEvent({pool,authorize,tenantId,eventId,actorId}){
 for(const value of [tenantId,eventId,actorId])if(typeof value!=='string'||!value.trim())throw new TypeError('Identifier required');
 if(typeof authorize!=='function'||await authorize({tenantId,eventId,actorId,action:'outbox:replay'})!==true)throw new Error('Forbidden');
 const result=await pool.query('UPDATE enterprise_workflow_outbox SET dead_at=NULL,attempts=0,available_at=now(),lease_token=NULL,lease_until=NULL WHERE tenant_id=$1 AND event_id=$2 AND dead_at IS NOT NULL AND published_at IS NULL',[tenantId,eventId]);
 return {replayed:result.rowCount===1};
}
