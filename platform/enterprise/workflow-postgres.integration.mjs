import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
import {createPostgresWorkflowRepository} from './workflow-postgres.mjs';
import {WorkflowConflict} from './workflow-store.mjs';
test('PostgreSQL atomic persistence, replay and tenant isolation',async()=>{
 const pool=new pg.Pool({connectionString:process.env.ENTERPRISE_TEST_DATABASE_URL});
 const tenant=randomUUID(),other=randomUUID();
 try{
 await pool.query(await readFile(new URL('./sql/workflow-v1.sql',import.meta.url),'utf8'));
 const repo=createPostgresWorkflowRepository(pool);
 const initial={id:'I',revision:0,state:'draft'};
 await repo.create(tenant,initial);await repo.create(other,initial);
 const input=id=>({tenantId:tenant,expectedRevision:0,request:id,result:{instance:{...initial,revision:1,state:'approved'},audit:{id,instanceId:'I',revision:1}}});
 const attempts=await Promise.allSettled([repo.commit(input('A')),repo.commit(input('B'))]);
 assert.equal(attempts.filter(x=>x.status==='fulfilled').length,1);
 assert.ok(attempts.find(x=>x.status==='rejected').reason instanceof WorkflowConflict);
 const winner=attempts.find(x=>x.status==='fulfilled').value;
 assert.deepEqual(await repo.commit(input(winner.audit.id)),winner);
 assert.equal((await repo.get(tenant,'I')).revision,1);
 assert.equal((await repo.get(other,'I')).revision,0);
 assert.deepEqual(await repo.listAudit(tenant,'I'),[winner.audit]);
 assert.equal(await repo.findEvent(other,winner.audit.id),null);
 assert.equal((await pool.query('SELECT * FROM enterprise_workflow_outbox WHERE tenant_id=$1',[tenant])).rowCount,1);
 const stale={...input('stale'),expectedRevision:4,result:{instance:{...initial,revision:5},audit:{id:'stale',instanceId:'I',revision:5}}};
 await assert.rejects(repo.commit(stale),WorkflowConflict);
 assert.equal(await repo.findEvent(tenant,'stale'),null);
 }finally{
 try{for(const table of ['enterprise_workflow_outbox','enterprise_workflow_events','enterprise_workflow_instances'])await pool.query('DELETE FROM '+table+' WHERE tenant_id IN ($1,$2)',[tenant,other]);}finally{await pool.end();}
 }
});
