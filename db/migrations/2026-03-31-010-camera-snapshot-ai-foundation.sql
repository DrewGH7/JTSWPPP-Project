-- Adds the first durable camera snapshot and AI-run contract so Sprint 7
-- can bind camera capture, stored artifacts, and AI report processing
-- back to the existing report lifecycle.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

ALTER TABLE cameras
  ADD COLUMN IF NOT EXISTS provider_type text,
  ADD COLUMN IF NOT EXISTS network_host text,
  ADD COLUMN IF NOT EXISTS network_port integer,
  ADD COLUMN IF NOT EXISTS logical_channel integer,
  ADD COLUMN IF NOT EXISTS snapshot_method text,
  ADD COLUMN IF NOT EXISTS stream_protocol text,
  ADD COLUMN IF NOT EXISTS supports_snapshot boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS supports_ptz boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS credential_secret_ref text,
  ADD COLUMN IF NOT EXISTS last_snapshot_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_snapshot_status text;

ALTER TABLE cameras
  DROP CONSTRAINT IF EXISTS cameras_provider_type_check;

ALTER TABLE cameras
  ADD CONSTRAINT cameras_provider_type_check
  CHECK (
    provider_type IS NULL
    OR provider_type IN ('reolink', 'generic')
  );

ALTER TABLE cameras
  DROP CONSTRAINT IF EXISTS cameras_snapshot_method_check;

ALTER TABLE cameras
  ADD CONSTRAINT cameras_snapshot_method_check
  CHECK (
    snapshot_method IS NULL
    OR snapshot_method IN ('cgi', 'rtsp_frame', 'manual')
  );

ALTER TABLE cameras
  DROP CONSTRAINT IF EXISTS cameras_stream_protocol_check;

ALTER TABLE cameras
  ADD CONSTRAINT cameras_stream_protocol_check
  CHECK (
    stream_protocol IS NULL
    OR stream_protocol IN ('http', 'https', 'rtsp', 'hls')
  );

ALTER TABLE cameras
  DROP CONSTRAINT IF EXISTS cameras_last_snapshot_status_check;

ALTER TABLE cameras
  ADD CONSTRAINT cameras_last_snapshot_status_check
  CHECK (
    last_snapshot_status IS NULL
    OR last_snapshot_status IN ('idle', 'captured', 'failed', 'pending')
  );

CREATE TABLE IF NOT EXISTS camera_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  camera_id uuid NOT NULL REFERENCES cameras(id) ON DELETE CASCADE,
  site_id uuid NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  report_id uuid REFERENCES reports(id) ON DELETE SET NULL,
  storage_key text NOT NULL,
  storage_bucket text NOT NULL,
  mime_type text NOT NULL DEFAULT 'image/jpeg',
  captured_at timestamptz NOT NULL DEFAULT now(),
  capture_source text NOT NULL DEFAULT 'manual',
  capture_status text NOT NULL DEFAULT 'captured',
  width integer,
  height integer,
  sha256 text,
  created_by_user_id uuid REFERENCES "Users"(uuid) ON DELETE SET NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb
);

ALTER TABLE camera_snapshots
  DROP CONSTRAINT IF EXISTS camera_snapshots_capture_source_check;

ALTER TABLE camera_snapshots
  ADD CONSTRAINT camera_snapshots_capture_source_check
  CHECK (
    capture_source IN ('manual', 'scheduled', 'report_request', 'incident')
  );

ALTER TABLE camera_snapshots
  DROP CONSTRAINT IF EXISTS camera_snapshots_capture_status_check;

ALTER TABLE camera_snapshots
  ADD CONSTRAINT camera_snapshots_capture_status_check
  CHECK (
    capture_status IN ('captured', 'failed', 'pending')
  );

CREATE INDEX IF NOT EXISTS idx_camera_snapshots_camera_captured
  ON camera_snapshots(camera_id, captured_at DESC);

CREATE INDEX IF NOT EXISTS idx_camera_snapshots_site_captured
  ON camera_snapshots(site_id, captured_at DESC);

CREATE INDEX IF NOT EXISTS idx_camera_snapshots_report
  ON camera_snapshots(report_id)
  WHERE report_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS report_snapshot_selections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  snapshot_id uuid NOT NULL REFERENCES camera_snapshots(id) ON DELETE CASCADE,
  selected_by_user_id uuid REFERENCES "Users"(uuid) ON DELETE SET NULL,
  selected_at timestamptz NOT NULL DEFAULT now(),
  selection_order integer NOT NULL DEFAULT 0
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_report_snapshot_selections_unique
  ON report_snapshot_selections(report_id, snapshot_id);

CREATE INDEX IF NOT EXISTS idx_report_snapshot_selections_report_order
  ON report_snapshot_selections(report_id, selection_order, selected_at);

CREATE TABLE IF NOT EXISTS report_ai_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  site_id uuid NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  requested_by_user_id uuid REFERENCES "Users"(uuid) ON DELETE SET NULL,
  provider text NOT NULL DEFAULT 'openai',
  model text,
  status text NOT NULL DEFAULT 'queued',
  started_at timestamptz,
  completed_at timestamptz,
  findings jsonb NOT NULL DEFAULT '{}'::jsonb,
  artifact_storage_key text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb
);

ALTER TABLE report_ai_runs
  DROP CONSTRAINT IF EXISTS report_ai_runs_status_check;

ALTER TABLE report_ai_runs
  ADD CONSTRAINT report_ai_runs_status_check
  CHECK (
    status IN ('queued', 'running', 'completed', 'failed', 'cancelled')
  );

CREATE INDEX IF NOT EXISTS idx_report_ai_runs_report_started
  ON report_ai_runs(report_id, started_at DESC);

CREATE INDEX IF NOT EXISTS idx_report_ai_runs_site_status
  ON report_ai_runs(site_id, status);
