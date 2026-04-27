-- Adds protected backend storage for per-camera credentials so camera
-- onboarding can stay a single admin workflow without storing raw device
-- secrets on the cameras row.

CREATE TABLE IF NOT EXISTS camera_credential_secrets (
  camera_id uuid PRIMARY KEY REFERENCES cameras(id) ON DELETE CASCADE,
  credential_alias text NOT NULL,
  encrypted_username text NOT NULL,
  encrypted_password text NOT NULL,
  created_by_user_id uuid REFERENCES "Users"(uuid) ON DELETE SET NULL,
  updated_by_user_id uuid REFERENCES "Users"(uuid) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE camera_credential_secrets
  DROP CONSTRAINT IF EXISTS camera_credential_secrets_alias_non_empty;

ALTER TABLE camera_credential_secrets
  ADD CONSTRAINT camera_credential_secrets_alias_non_empty
  CHECK (btrim(credential_alias) <> '');

CREATE INDEX IF NOT EXISTS idx_camera_credential_secrets_alias
  ON camera_credential_secrets(credential_alias);
