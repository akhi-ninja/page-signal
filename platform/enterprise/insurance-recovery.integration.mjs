import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import pg from 'pg';
import {createPostgresWorkflowRepository} from './workflow-postgres.mjs';
import {createWorkflowService,WorkflowConflict} from './workflow-store.mjs';

test('insurance handoff survives pool restart, replay and stale retry',async()=>{
 const url=process.env.ENTERPRISE_TEST_DATABASE_URL;
 assert.ok(url,'Dedicated integration database required');
 const tenantId=randomUUID(),actorId='demo-reviewer',instanceId='DEMO-1042';
 const definition={id:'insurance-handoff',version:'1',initialState:'received',transitions:[{from:'received',event:'validate',to:'validated'},{from:'validated',event:'delivery_failed',to:'retry_pending'},{from:'retry_pending',event:'retry',to:'review_pending'}]};
 let pool=new pg.Pool({connectionString:url});
 const service=()=>createWorkflowService({repository:createPostgresWorkflowRepository(pool),resolveDefinition:()=>definition,authorize:i=>i.tenantId===tenantId&&i.actorId===actorId});
 const event=(event,eventId,expectedRevision)=>({tenantId,instanceId,actorId,event,eventId,expectedRevision,occurredAt:'2027-01-01T00:00:00.000Z'});
 try{
 await pool.query(await readFile(new URL('./sql/workflow-v1.sql',import.meta.url),'utf8'));
 let s=service();
 await s.start({tenantId,id:instanceId,definitionId:definition.id,definitionVersion:'1',actorId});
 await s.apply(event('validate','E1',0));
 await s.apply(event('delivery_failed','E2',1));
 await pool.end();pool=new pg.Pool({connectionString:url});s=service();
 const repo=createPostgresWorkflowRepository(pool);
 const recovered=await repo.get(tenantId,instanceId);
 assert.equal(recovered.state,'retry_pending');assert.equal(recovered.revision,2);
 const retry=event('retry','E3',2);
 const first=await s.apply(retry);
 assert.equal(first.instance.state,'review_pending');
 assert.deepEqual(await s.apply(retry),first);
 await assert.rejects(s.apply(event('retry','E4',2)),WorkflowConflict);
 await assert.rejects(s.apply({...retry,actorId:'unauthorized'}),/Forbidden/);
 assert.equal(await repo.get(randomUUID(),instanceId),null);
 assert.equal((await repo.listAudit(tenantId,instanceId)).length,3);
 assert.equal((await pool.query('SELECT * FROM enterprise_workflow_outbox WHERE tenant_id=$1',[tenantId])).rowCount,3);
 }finally{
 try{for(const table of ['enterprise_workflow_outbox','enterprise_workflow_events','enterprise_workflow_instances'])await pool.query('DELETE FROM '+table+' WHERE tenant_id=$1',[tenantId]);}finally{await pool.end();}
 }
});
