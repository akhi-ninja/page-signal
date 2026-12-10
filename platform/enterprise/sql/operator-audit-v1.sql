BEGIN;
CREATE TABLE IF NOT EXISTS enterprise_operator_audit (
 tenant_id text NOT NULL, audit_id uuid NOT NULL, actor_id text NOT NULL,
 operation text NOT NULL CHECK(operation IN ('dispatch','replay')),
 event_id text, outcome text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,audit_id)
);
CREATE INDEX IF NOT EXISTS enterprise_operator_audit_recent ON enterprise_operator_audit(tenant_id,created_at DESC,audit_id);
COMMIT;
