import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const cleanupModule = require('../../scripts/auth/cleanup-auth-sessions.cjs') as {
  DEFAULT_RETENTION_DAYS: number;
  parseRetentionDays: () => number;
  runCleanup: (args: {
    client: { query: ReturnType<typeof vi.fn> };
    retentionDays: number;
    dryRun: boolean;
  }) => Promise<Record<string, number | string>>;
};

describe('auth session cleanup runner', () => {
  afterEach(() => {
    delete process.env.AUTH_SESSION_RETENTION_DAYS;
  });

  it('uses the default retention window when no override is provided', () => {
    expect(cleanupModule.parseRetentionDays()).toBe(cleanupModule.DEFAULT_RETENTION_DAYS);
  });

  it('reports eligible rows in dry-run mode without issuing a delete query', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce({
        rows: [{ total: 3 }],
      });

    const result = await cleanupModule.runCleanup({
      client: { query },
      retentionDays: 90,
      dryRun: true,
    });

    expect(result).toEqual({
      action: 'auth_session_cleanup_dry_run',
      retentionDays: 90,
      rowsEligibleForDeletion: 3,
    });
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('deletes only after counting when dry-run mode is disabled', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce({
        rows: [{ total: 2 }],
      })
      .mockResolvedValueOnce({
        rowCount: 2,
      });

    const result = await cleanupModule.runCleanup({
      client: { query },
      retentionDays: 90,
      dryRun: false,
    });

    expect(result).toEqual({
      action: 'auth_session_cleanup',
      retentionDays: 90,
      rowsDeleted: 2,
      rowsEligibleForDeletion: 2,
    });
    expect(query).toHaveBeenCalledTimes(2);
  });
});
