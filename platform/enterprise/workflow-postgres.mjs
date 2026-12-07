import {WorkflowConflict} from './workflow-store.mjs';
export function createPostgresWorkflowRepository(pool){
 if(typeof pool?.connect!=='function'||typeof pool.query!=='function')throw new TypeError('PostgreSQL pool required');
 return {
 async create(tenantId,instance){
 const r=await pool.query('INSERT INTO enterprise_workflow_instances(tenant_id,instance_id,revision,instance) VALUES($1,$2,$3,$4::jsonb) ON CONFLICT DO NOTHING',[tenantId,instance.id,instance.revision,JSON.stringify(instance)]);
 if(r.rowCount!==1)throw new WorkflowConflict('Instance exists');
 },
 async get(tenantId,id){return (await pool.query('SELECT instance FROM enterprise_workflow_instances WHERE tenant_id=$1 AND instance_id=$2',[tenantId,id])).rows[0]?.instance??null;},
 async findEvent(tenantId,eventId){return (await pool.query('SELECT request,result FROM enterprise_workflow_events WHERE tenant_id=$1 AND event_id=$2',[tenantId,eventId])).rows[0]??null;},
 async listAudit(tenantId,id){return (await pool.query("SELECT result->'audit' AS audit FROM enterprise_workflow_events WHERE tenant_id=$1 AND instance_id=$2 ORDER BY revision",[tenantId,id])).rows.map(r=>r.audit);},
 async commit({tenantId,expectedRevision,request,result}){
 const {instance,audit}=result;
 if(instance.id!==audit.instanceId||instance.revision!==expectedRevision+1||audit.revision!==instance.revision)throw new TypeError('Invalid transition result');
 const client=await pool.connect();let discard=false;
 try{
 await client.query('BEGIN ISOLATION LEVEL READ COMMITTED');
 // Reserve the tenant-scoped event before changing state. Conflicting inserts wait for the winner.
 const inserted=await client.query('INSERT INTO enterprise_workflow_events(tenant_id,event_id,instance_id,revision,request,result) VALUES($1,$2,$3,$4,$5,$6::jsonb) ON CONFLICT DO NOTHING RETURNING event_id',[tenantId,audit.id,instance.id,instance.revision,request,JSON.stringify(result)]);
 if(!inserted.rowCount){
 const prior=(await client.query('SELECT request,result FROM enterprise_workflow_events WHERE tenant_id=$1 AND event_id=$2',[tenantId,audit.id])).rows[0];
 if(!prior||prior.request!==request)throw new WorkflowConflict('Event or revision conflict');
 await client.query('COMMIT');return prior.result;
 }
 const updated=await client.query('UPDATE enterprise_workflow_instances SET revision=$3,instance=$4::jsonb WHERE tenant_id=$1 AND instance_id=$2 AND revision=$5',[tenantId,instance.id,instance.revision,JSON.stringify(instance),expectedRevision]);
 if(updated.rowCount!==1)throw new WorkflowConflict('Revision mismatch');
 await client.query('INSERT INTO enterprise_workflow_outbox(tenant_id,event_id,payload) VALUES($1,$2,$3::jsonb)',[tenantId,audit.id,JSON.stringify({schemaVersion:'1.0',type:'workflow.transitioned',instanceId:instance.id,revision:instance.revision,eventId:audit.id})]);
 await client.query('COMMIT');return result;
 }catch(error){try{await client.query('ROLLBACK');}catch{discard=true;}if(error.code==='23503')throw new WorkflowConflict('Missing instance');throw error;}finally{client.release(discard);}
 }
 };
}
