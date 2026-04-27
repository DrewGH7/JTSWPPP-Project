-- Adds a durable account-disable timestamp so user lifecycle events can revoke sessions immediately.
ALTER TABLE "Users"
ADD COLUMN IF NOT EXISTS disabled_at timestamptz;
