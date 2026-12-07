import {randomUUID} from 'node:crypto';
const integer=(v,min,max)=>{if(!Number.isSafeInteger(v)||v<min||v>max)throw new TypeError('Invalid numeric option');return v;};
export function createOutboxDispatcher({pool,tenantId,deliver,leaseMs=60000,maxAttempts=5,baseDelayMs=1000,maxDelayMs=3600000}){
 if(!pool?.query||typeof deliver!=='function'||typeof tenantId!=='string'||!tenantId.trim())throw new TypeError('Pool, tenant and delivery adapter required');
 integer(leaseMs,100,3600000);integer(maxAttempts,1,100);integer(baseDelayMs,1,86400000);integer(maxDelayMs,baseDelayMs,86400000);
 return {async runOnce(){
 // Expired final attempts are terminal, including worker crashes.
 await pool.query("UPDATE enterprise_workflow_outbox SET dead_at=now(),lease_token=NULL,lease_until=NULL WHERE tenant_id=$1 AND published_at IS NULL AND dead_at IS NULL AND attempts >= $2 AND (lease_until IS NULL OR lease_until<=now())",[tenantId,maxAttempts]);
 const token=randomUUID();
 const row=(await pool.query(`WITH candidate AS (
 SELECT tenant_id,event_id FROM enterprise_workflow_outbox
 WHERE tenant_id=$1 AND published_at IS NULL AND dead_at IS NULL AND available_at<=now()
 AND (lease_until IS NULL OR lease_until<=now()) AND attempts<$4
 ORDER BY available_at,created_at,event_id LIMIT 1 FOR UPDATE SKIP LOCKED
 ) UPDATE enterprise_workflow_outbox o SET lease_token=$2,lease_until=now()+$3::bigint*interval '1 millisecond',attempts=o.attempts+1
 FROM candidate c WHERE o.tenant_id=c.tenant_id AND o.event_id=c.event_id RETURNING o.event_id,o.payload,o.attempts`,[tenantId,token,leaseMs,maxAttempts])).rows[0];
 if(!row)return {status:'idle'};
 let failed=false;
 try{await deliver({tenantId,eventId:row.event_id,payload:row.payload,attempt:row.attempts});}catch{failed=true;}
 const args=[tenantId,row.event_id,token];
 const fence=" WHERE tenant_id=$1 AND event_id=$2 AND lease_token=$3 AND lease_until>now() AND published_at IS NULL AND dead_at IS NULL";
 let status,update;
 if(!failed){status='published';update=await pool.query('UPDATE enterprise_workflow_outbox SET published_at=now(),lease_token=NULL,lease_until=NULL'+fence,args);}
 else if(row.attempts>=maxAttempts){status='dead';update=await pool.query('UPDATE enterprise_workflow_outbox SET dead_at=now(),lease_token=NULL,lease_until=NULL'+fence,args);}
 else{status='retry';const delay=Math.min(maxDelayMs,baseDelayMs*2**(row.attempts-1));update=await pool.query("UPDATE enterprise_workflow_outbox SET available_at=now()+$4::bigint*interval '1 millisecond',lease_token=NULL,lease_until=NULL"+fence,[...args,delay]);}
 return {status:update.rowCount===1?status:'lease_lost',eventId:row.event_id};
 }};
}
