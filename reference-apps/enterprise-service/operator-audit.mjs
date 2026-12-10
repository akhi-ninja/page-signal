import {randomUUID} from 'node:crypto';
export function createOperatorAudit({pool,tenantId,actorId}){
 if(!pool?.query||!tenantId||!actorId)throw TypeError('Explicit audit principal required');
 return {
 async record(operation,eventId,outcome){await pool.query('INSERT INTO enterprise_operator_audit(tenant_id,audit_id,actor_id,operation,event_id,outcome) VALUES($1,$2,$3,$4,$5,$6)',[tenantId,randomUUID(),actorId,operation,eventId??null,outcome]);},
 async list(){return (await pool.query('SELECT audit_id,actor_id,operation,event_id,outcome,created_at FROM enterprise_operator_audit WHERE tenant_id=$1 ORDER BY created_at DESC,audit_id LIMIT 100',[tenantId])).rows}
 };
}
