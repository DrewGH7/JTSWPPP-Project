import { afterEach } from 'vitest';

// Test-only defaults keep auth modules from throwing when helpers inspect required environment variables.
process.env.JWT_SECRET = process.env.JWT_SECRET ?? 'test-jwt-secret';
process.env.DATABASE_URL =
  process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/test';

afterEach(() => {
  // Reset env changes made inside individual tests so auth/session cases remain isolated.
  delete process.env.AUTH_SESSION_RETENTION_DAYS;
  delete process.env.AUTH_SESSION_CLEANUP_DRY_RUN;
});
