-- Backfills legacy Users table behavior so new inserts do not need to manually
-- provide uuid/created_at forever.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

ALTER TABLE "Users"
  ALTER COLUMN uuid SET DEFAULT gen_random_uuid(),
  ALTER COLUMN created_at SET DEFAULT now();
