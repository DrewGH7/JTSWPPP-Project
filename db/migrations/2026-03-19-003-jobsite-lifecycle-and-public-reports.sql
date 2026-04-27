-- Adds explicit jobsite lifecycle and report publication workflow fields so
-- pending approvals and public finalized-report listings no longer overload
-- the legacy compliance-status columns.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

ALTER TABLE sites
  ADD COLUMN IF NOT EXISTS lifecycle_status text NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS approved_by_user_id uuid REFERENCES "Users"(uuid) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS created_by_user_id uuid REFERENCES "Users"(uuid) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS needs_review boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS review_requested_at timestamptz,
  ADD COLUMN IF NOT EXISTS public_slug text,
  ADD COLUMN IF NOT EXISTS site_contact_name text,
  ADD COLUMN IF NOT EXISTS site_contact_phone text,
  ADD COLUMN IF NOT EXISTS site_contact_email text,
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE sites
  ALTER COLUMN location DROP NOT NULL;

ALTER TABLE sites
  DROP CONSTRAINT IF EXISTS sites_lifecycle_status_check;

ALTER TABLE sites
  ADD CONSTRAINT sites_lifecycle_status_check
  CHECK (lifecycle_status IN ('pending', 'active', 'archived'));

UPDATE sites
SET lifecycle_status = CASE
  WHEN status::text = 'pending' THEN 'pending'
  ELSE 'active'
END
WHERE lifecycle_status IS DISTINCT FROM CASE
  WHEN status::text = 'pending' THEN 'pending'
  ELSE 'active'
END;

UPDATE sites
SET public_slug = CONCAT(
  NULLIF(
    REGEXP_REPLACE(
      LOWER(TRIM(name)),
      '[^a-z0-9]+',
      '-',
      'g'
    ),
    ''
  ),
  '-',
  LEFT(id::text, 8)
)
WHERE public_slug IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_sites_public_slug
  ON sites(public_slug);

CREATE INDEX IF NOT EXISTS idx_sites_lifecycle_status
  ON sites(lifecycle_status);

CREATE INDEX IF NOT EXISTS idx_sites_needs_review
  ON sites(needs_review);

ALTER TABLE reports
  ADD COLUMN IF NOT EXISTS workflow_status text NOT NULL DEFAULT 'draft',
  ADD COLUMN IF NOT EXISTS submitted_at timestamptz,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS reviewed_by_user_id uuid REFERENCES "Users"(uuid) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS finalized_at timestamptz,
  ADD COLUMN IF NOT EXISTS published_at timestamptz,
  ADD COLUMN IF NOT EXISTS published_by_user_id uuid REFERENCES "Users"(uuid) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE reports
  DROP CONSTRAINT IF EXISTS reports_workflow_status_check;

ALTER TABLE reports
  ADD CONSTRAINT reports_workflow_status_check
  CHECK (workflow_status IN ('draft', 'pending_review', 'reviewed', 'finalized', 'cancelled'));

UPDATE reports
SET workflow_status = CASE
  WHEN report_path IS NOT NULL THEN 'finalized'
  ELSE 'draft'
END
WHERE workflow_status IS DISTINCT FROM CASE
  WHEN report_path IS NOT NULL THEN 'finalized'
  ELSE 'draft'
END;

UPDATE reports
SET finalized_at = COALESCE(finalized_at, generated_at)
WHERE workflow_status = 'finalized';

CREATE INDEX IF NOT EXISTS idx_reports_site_workflow_status
  ON reports(site_id, workflow_status);

CREATE INDEX IF NOT EXISTS idx_reports_published
  ON reports(site_id, published_at)
  WHERE published_at IS NOT NULL;
