BEGIN;
CREATE TABLE IF NOT EXISTS enterprise_workflow_instances (
 tenant_id text NOT NULL, instance_id text NOT NULL, revision bigint NOT NULL CHECK (revision BETWEEN 0 AND 9007199254740991), instance jsonb NOT NULL,
 PRIMARY KEY (tenant_id,instance_id)
);
CREATE TABLE IF NOT EXISTS enterprise_workflow_events (
 tenant_id text NOT NULL,event_id text NOT NULL,instance_id text NOT NULL,revision bigint NOT NULL,request text NOT NULL,result jsonb NOT NULL,
 PRIMARY KEY(tenant_id,event_id), UNIQUE(tenant_id,instance_id,revision),
 FOREIGN KEY(tenant_id,instance_id) REFERENCES enterprise_workflow_instances(tenant_id,instance_id)
);
CREATE TABLE IF NOT EXISTS enterprise_workflow_outbox (
 tenant_id text NOT NULL,event_id text NOT NULL,payload jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),published_at timestamptz,
 PRIMARY KEY(tenant_id,event_id),
 FOREIGN KEY(tenant_id,event_id) REFERENCES enterprise_workflow_events(tenant_id,event_id)
);
CREATE INDEX IF NOT EXISTS enterprise_outbox_pending_idx ON enterprise_workflow_outbox(created_at,tenant_id,event_id) WHERE published_at IS NULL;
COMMIT;
