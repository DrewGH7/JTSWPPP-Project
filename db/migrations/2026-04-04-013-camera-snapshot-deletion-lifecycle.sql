-- Adds soft-delete lifecycle fields so transient review-queue captures can be
-- removed from the media workspace while bucket cleanup remains auditable.

ALTER TABLE camera_snapshots
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_by_user_id uuid REFERENCES "Users"(uuid) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS storage_delete_status text NOT NULL DEFAULT 'present',
  ADD COLUMN IF NOT EXISTS storage_deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS storage_delete_error text;

ALTER TABLE camera_snapshots
  DROP CONSTRAINT IF EXISTS camera_snapshots_storage_delete_status_check;

ALTER TABLE camera_snapshots
  ADD CONSTRAINT camera_snapshots_storage_delete_status_check
  CHECK (
    storage_delete_status IN ('present', 'pending_cleanup', 'deleted')
  );

UPDATE camera_snapshots
SET storage_delete_status = 'present'
WHERE storage_delete_status IS NULL;

DROP INDEX IF EXISTS idx_camera_snapshots_site_visibility_captured;

CREATE INDEX IF NOT EXISTS idx_camera_snapshots_site_visibility_captured_active
  ON camera_snapshots(site_id, visibility_state, captured_at DESC)
  WHERE capture_status = 'captured'
    AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_camera_snapshots_cleanup_pending
  ON camera_snapshots(storage_delete_status, deleted_at DESC)
  WHERE deleted_at IS NOT NULL
    AND storage_delete_status = 'pending_cleanup';
