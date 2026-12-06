import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
import {createPostgresWorkflowRepository} from './workflow-postgres.mjs';
import {createOutboxDispatcher} from './outbox.mjs';
test('concurrent claims, retry, dead letter and expired lease recovery',async()=>{
 const pool=new pg.Pool({connectionString:process.env.ENTERPRISE_TEST_DATABASE_URL});
 const tenant=randomUUID(),other=randomUUID();
 try{
 for(const name of ['workflow-v1','outbox-v2'])await pool.query(await readFile(new URL('./sql/'+name+'.sql',import.meta.url),'utf8'));
 const repo=createPostgresWorkflowRepository(pool);
 async function seed(t,id){
 await repo.create(t,{id,revision:0});
 await repo.commit({tenantId:t,expectedRevision:0,request:id,result:{instance:{id,revision:1},audit:{id,instanceId:id,revision:1}}});
 }
 await seed(tenant,'A');await seed(tenant,'B');await seed(other,'A');
 const seen=[];
 const worker=createOutboxDispatcher({pool,tenantId:tenant,deliver:async e=>seen.push(e.eventId)});
 const results=await Promise.all([worker.runOnce(),worker.runOnce()]);
 assert.deepEqual(results.map(x=>x.status),['published','published']);
 assert.deepEqual(seen.sort(),['A','B']);
 assert.equal((await worker.runOnce()).status,'idle');
 await seed(tenant,'C');
 const failing=createOutboxDispatcher({pool,tenantId:tenant,maxAttempts:2,baseDelayMs:1,deliver:async()=>{throw Error('test');}});
 assert.equal((await failing.runOnce()).status,'retry');
 await pool.query("UPDATE enterprise_workflow_outbox SET available_at=now()-interval '1 second' WHERE tenant_id=$1 AND event_id='C'",[tenant]);
 assert.equal((await failing.runOnce()).status,'dead');
 await seed(tenant,'D');
 await pool.query("UPDATE enterprise_workflow_outbox SET attempts=1,lease_token=$2,lease_until=now()-interval '1 second' WHERE tenant_id=$1 AND event_id='D'",[tenant,randomUUID()]);
 assert.equal((await worker.runOnce()).status,'published');
 assert.equal((await pool.query('SELECT attempts FROM enterprise_workflow_outbox WHERE tenant_id=$1 AND event_id=$2',[tenant,'D'])).rows[0].attempts,2);
 assert.equal((await pool.query('SELECT published_at FROM enterprise_workflow_outbox WHERE tenant_id=$1',[other])).rows[0].published_at,null);
 }finally{try{for(const table of ['enterprise_workflow_outbox','enterprise_workflow_events','enterprise_workflow_instances'])await pool.query('DELETE FROM '+table+' WHERE tenant_id IN ($1,$2)',[tenant,other]);}finally{await pool.end();}}
});
