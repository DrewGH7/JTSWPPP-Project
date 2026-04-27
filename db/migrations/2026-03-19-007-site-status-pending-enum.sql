-- Adds the legacy DB enum member needed for the new pending-compliance state.
-- This must run before any migration or route writes `status = 'pending'`.

ALTER TYPE site_status ADD VALUE IF NOT EXISTS 'pending';
