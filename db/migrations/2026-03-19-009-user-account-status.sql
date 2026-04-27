-- Adds an explicit user account lifecycle state for admin management.
-- Pending accounts remain usable for the current MVP rollout, while disabled
-- accounts continue to be blocked via disabled_at + session revocation.

ALTER TABLE "Users"
  ADD COLUMN IF NOT EXISTS account_status text NOT NULL DEFAULT 'active';

ALTER TABLE "Users"
  DROP CONSTRAINT IF EXISTS users_account_status_check;

ALTER TABLE "Users"
  ADD CONSTRAINT users_account_status_check
  CHECK (account_status IN ('pending', 'active', 'disabled'));

UPDATE "Users" u
SET account_status = CASE
  WHEN u.disabled_at IS NOT NULL THEN 'disabled'
  WHEN c.review_status = 'pending_review' THEN 'pending'
  ELSE 'active'
END
FROM companies c
WHERE c.id = u.company_id
  AND (
    u.account_status IS NULL
    OR u.account_status NOT IN ('pending', 'active', 'disabled')
  );

UPDATE "Users"
SET account_status = CASE
  WHEN disabled_at IS NOT NULL THEN 'disabled'
  ELSE 'active'
END
WHERE company_id IS NULL
  AND (
    account_status IS NULL
    OR account_status NOT IN ('pending', 'active', 'disabled')
  );

CREATE INDEX IF NOT EXISTS idx_users_account_status
  ON "Users"(account_status);
