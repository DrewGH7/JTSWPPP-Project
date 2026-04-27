-- Adds explicit report assignment fields so inspection initiation and
-- single-reviewer workflow can be enforced without overloading metadata.

ALTER TABLE reports
  ADD COLUMN IF NOT EXISTS initiated_by_user_id uuid REFERENCES "Users"(uuid) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS assigned_inspector_user_id uuid REFERENCES "Users"(uuid) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_reports_assigned_inspector_status
  ON reports(assigned_inspector_user_id, workflow_status);
