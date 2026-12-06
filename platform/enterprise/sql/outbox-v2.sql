BEGIN;
ALTER TABLE enterprise_workflow_outbox
 ADD COLUMN IF NOT EXISTS attempts integer NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS available_at timestamptz NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS lease_until timestamptz,
 ADD COLUMN IF NOT EXISTS lease_token uuid,
 ADD COLUMN IF NOT EXISTS dead_at timestamptz;
CREATE INDEX IF NOT EXISTS enterprise_outbox_ready_idx ON enterprise_workflow_outbox(tenant_id,available_at,created_at) WHERE published_at IS NULL AND dead_at IS NULL;
COMMIT;
