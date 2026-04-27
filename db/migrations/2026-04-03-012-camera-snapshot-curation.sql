-- Adds curation state to camera snapshots so the UI can separate transient
-- operational captures from gallery-worthy evidence and report-bound media.

ALTER TABLE camera_snapshots
  ADD COLUMN IF NOT EXISTS visibility_state text NOT NULL DEFAULT 'gallery';

ALTER TABLE camera_snapshots
  DROP CONSTRAINT IF EXISTS camera_snapshots_visibility_state_check;

ALTER TABLE camera_snapshots
  ADD CONSTRAINT camera_snapshots_visibility_state_check
  CHECK (
    visibility_state IN ('transient', 'gallery', 'report_selected')
  );

UPDATE camera_snapshots
SET visibility_state = 'report_selected'
WHERE id IN (
  SELECT snapshot_id
  FROM report_snapshot_selections
);

CREATE INDEX IF NOT EXISTS idx_camera_snapshots_site_visibility_captured
  ON camera_snapshots(site_id, visibility_state, captured_at DESC)
  WHERE capture_status = 'captured';
