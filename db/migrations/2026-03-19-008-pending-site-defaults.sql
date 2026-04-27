-- Normalizes legacy pending/unapproved jobsites that were created before
-- compliance defaults were corrected. Newly created sites now start with
-- status='pending' and compliance_score=0 until inspection scoring exists.

UPDATE sites
SET
  lifecycle_status = COALESCE(lifecycle_status, 'pending'),
  status = 'pending',
  compliance_score = 0,
  updated_at = now()
WHERE
  approved_at IS NULL
  AND (
    lifecycle_status = 'pending'
    OR lifecycle_status IS NULL
  )
  AND (
    status::text IN ('warning', 'compliant', 'pending')
    OR compliance_score IS DISTINCT FROM 0
  );
