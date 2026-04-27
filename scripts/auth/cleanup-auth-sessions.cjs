const { Client } = require('pg');

// Retain revoked or expired sessions for 90 days by default so short-term audit history is preserved.
const DEFAULT_RETENTION_DAYS = 90;

// Reads the retention window from the environment so scheduled jobs can tune retention without code changes.
function parseRetentionDays() {
  const rawValue = process.env.AUTH_SESSION_RETENTION_DAYS?.trim();

  if (!rawValue) {
    return DEFAULT_RETENTION_DAYS;
  }

  const parsedValue = Number.parseInt(rawValue, 10);
  if (!Number.isFinite(parsedValue) || parsedValue <= 0) {
    throw new Error('AUTH_SESSION_RETENTION_DAYS must be a positive integer.');
  }

  return parsedValue;
}

// Dry-run mode reports impact without deleting rows, which is safer for first-time operational rollout.
function isDryRun() {
  // Dry-run support lets operators confirm how many rows would be removed before scheduling the job.
  return process.argv.includes('--dry-run') || process.env.AUTH_SESSION_CLEANUP_DRY_RUN === 'true';
}

// The delete query removes only sessions that have been expired or revoked beyond the retention window.
function buildDeleteQuery() {
  return `
    DELETE FROM auth_sessions
    WHERE (
      revoked_at IS NOT NULL
      AND revoked_at < now() - ($1::int * interval '1 day')
    ) OR (
      revoked_at IS NULL
      AND expires_at < now() - ($1::int * interval '1 day')
    )
  `;
}

// The count query mirrors the delete predicate so dry-run output matches the real cleanup scope.
function buildCountQuery() {
  return `
    SELECT COUNT(*)::int AS total
    FROM auth_sessions
    WHERE (
      revoked_at IS NOT NULL
      AND revoked_at < now() - ($1::int * interval '1 day')
    ) OR (
      revoked_at IS NULL
      AND expires_at < now() - ($1::int * interval '1 day')
    )
  `;
}

// Runs the retention policy against an already-open PG client so the logic can be reused in tests.
async function runCleanup({ client, retentionDays, dryRun }) {
  const countResult = await client.query(buildCountQuery(), [retentionDays]);
  const rowsEligibleForDeletion = countResult.rows[0]?.total ?? 0;

  if (dryRun) {
    return {
      action: 'auth_session_cleanup_dry_run',
      retentionDays,
      rowsEligibleForDeletion,
    };
  }

  const deleteResult = await client.query(buildDeleteQuery(), [retentionDays]);

  return {
    action: 'auth_session_cleanup',
    retentionDays,
    rowsDeleted: deleteResult.rowCount ?? 0,
    rowsEligibleForDeletion,
  };
}

// Builds the direct PG client configuration used by the standalone cleanup job.
function createCleanupClient() {
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error('DATABASE_URL is required to clean up auth_sessions.');
  }

  // Use a direct PG client so this script can run independently of the Next.js runtime.
  return new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
  });
}

// Executes the retention job against the active DATABASE_URL and prints structured output for logs.
async function main() {
  const retentionDays = parseRetentionDays();
  const dryRun = isDryRun();
  const client = createCleanupClient();

  await client.connect();

  try {
    const result = await runCleanup({ client, retentionDays, dryRun });
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await client.end();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

module.exports = {
  DEFAULT_RETENTION_DAYS,
  buildCountQuery,
  buildDeleteQuery,
  createCleanupClient,
  isDryRun,
  main,
  parseRetentionDays,
  runCleanup,
};
