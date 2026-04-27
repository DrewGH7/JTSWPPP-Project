-- Introduces a minimal companies table and user-to-company linkage so public
-- contractor signup and jobsite creation can use canonical company scope.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  review_status text NOT NULL DEFAULT 'pending_review',
  contact_name text,
  contact_email text,
  contact_phone text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE companies
  ADD COLUMN IF NOT EXISTS review_status text NOT NULL DEFAULT 'pending_review',
  ADD COLUMN IF NOT EXISTS contact_name text,
  ADD COLUMN IF NOT EXISTS contact_email text,
  ADD COLUMN IF NOT EXISTS contact_phone text,
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE companies
  DROP CONSTRAINT IF EXISTS companies_review_status_check;

ALTER TABLE companies
  ADD CONSTRAINT companies_review_status_check
  CHECK (review_status IN ('pending_review', 'active', 'archived'));

ALTER TABLE "Users"
  ADD COLUMN IF NOT EXISTS company_id uuid REFERENCES companies(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_users_company_id
  ON "Users"(company_id);

CREATE INDEX IF NOT EXISTS idx_companies_review_status
  ON companies(review_status);
