import {createReferenceServer,tokenAuthorizer} from './server.mjs';
const port=Number(process.env.PORT??8080);
if(!Number.isInteger(port)||port<1||port>65535)throw new TypeError('Invalid port');
const authorize=tokenAuthorizer(process.env.PAGESIGNAL_SERVICE_TOKEN,(process.env.PAGESIGNAL_SERVICE_SCOPES??'').split(',').filter(Boolean));
let insuranceWorkflow=null,outboxOperations=null;
if(process.env.PAGESIGNAL_INSURANCE_WORKFLOW==='true'){
 const {default:pg}=await import('pg');
 const {createPostgresWorkflowRepository}=await import('../../platform/enterprise/workflow-postgres.mjs');
 const {createInsuranceWorkflowHandler}=await import('./insurance-workflow.mjs');
 if(!process.env.PAGESIGNAL_WORKFLOW_DATABASE_URL)throw Error('Workflow database required');
 const pool=new pg.Pool({connectionString:process.env.PAGESIGNAL_WORKFLOW_DATABASE_URL});
 await pool.query('SELECT 1 FROM enterprise_workflow_instances LIMIT 1');
 insuranceWorkflow=createInsuranceWorkflowHandler({repository:createPostgresWorkflowRepository(pool),tenantId:process.env.PAGESIGNAL_WORKFLOW_TENANT,actorId:process.env.PAGESIGNAL_WORKFLOW_ACTOR});
 if(process.env.PAGESIGNAL_OUTBOX_SIMULATION==='true'){
 if(process.env.PAGESIGNAL_WORKFLOW_DATABASE_URL!==process.env.PAGESIGNAL_OUTBOX_DEMO_DATABASE_URL)throw Error('Explicit dedicated demo database confirmation required');
 await pool.query('SELECT attempts,dead_at,lease_token FROM enterprise_workflow_outbox LIMIT 1');
 await pool.query('SELECT audit_id FROM enterprise_operator_audit LIMIT 1');
 const {createOutboxOperations}=await import('./outbox-operations.mjs');
 outboxOperations=createOutboxOperations({pool,tenantId:process.env.PAGESIGNAL_WORKFLOW_TENANT,actorId:process.env.PAGESIGNAL_WORKFLOW_ACTOR});
 }
}
createReferenceServer({authorize,insuranceWorkflow,outboxOperations,enableDocs:process.env.PAGESIGNAL_ENABLE_DOCS==='true'}).listen(port,process.env.HOST??'127.0.0.1');
