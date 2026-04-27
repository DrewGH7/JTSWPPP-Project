const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Client } = require('pg');

const MIGRATIONS_DIRECTORY = path.resolve(__dirname, '..', '..', 'db', 'migrations');
const STATUS_MODE = process.argv.includes('--status');

function getDatabaseUrl() {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required to run tracked migrations.');
  }
  return databaseUrl;
}

function createDbClient() {
  // The runner must work independently of the Next.js runtime, so it creates its own PG client.
  return new Client({
    connectionString: getDatabaseUrl(),
    ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
  });
}

function ensureMigrationsDirectoryExists() {
  if (!fs.existsSync(MIGRATIONS_DIRECTORY)) {
    throw new Error(`Migration directory not found: ${MIGRATIONS_DIRECTORY}`);
  }
}

function listMigrationFiles() {
  ensureMigrationsDirectoryExists();

  // Timestamp-prefixed file names provide deterministic ordering without extra metadata.
  return fs
    .readdirSync(MIGRATIONS_DIRECTORY)
    .filter((fileName) => fileName.endsWith('.sql'))
    .sort()
    .map((fileName) => {
      const filePath = path.join(MIGRATIONS_DIRECTORY, fileName);
      const sql = fs.readFileSync(filePath, 'utf8');

      return {
        name: fileName,
        filePath,
        sql,
        checksum: crypto.createHash('sha256').update(sql).digest('hex'),
      };
    });
}

async function schemaMigrationsTableExists(client) {
  const result = await client.query(`
    SELECT to_regclass('public.schema_migrations') AS table_name
  `);

  return Boolean(result.rows[0]?.table_name);
}

async function ensureSchemaMigrationsTable(client) {
  // Migration history is tracked in-database so every environment can answer "what has already run?"
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name text PRIMARY KEY,
      checksum text NOT NULL,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);
}

async function getAppliedMigrations(client) {
  if (!(await schemaMigrationsTableExists(client))) {
    return new Map();
  }

  const result = await client.query(`
    SELECT name, checksum, applied_at
    FROM schema_migrations
    ORDER BY name
  `);

  return new Map(
    result.rows.map((row) => [
      row.name,
      {
        checksum: row.checksum,
        appliedAt: row.applied_at,
      },
    ]),
  );
}

function buildStatusRows(migrationFiles, appliedMigrations) {
  return migrationFiles.map((migration) => {
    const appliedMigration = appliedMigrations.get(migration.name);
    const checksumChanged =
      Boolean(appliedMigration) && appliedMigration.checksum !== migration.checksum;

    return {
      name: migration.name,
      status: checksumChanged
        ? 'checksum_mismatch'
        : appliedMigration
          ? 'applied'
          : 'pending',
      appliedAt: appliedMigration?.appliedAt ?? null,
    };
  });
}

function assertNoChecksumDrift(statusRows) {
  const driftedMigration = statusRows.find((row) => row.status === 'checksum_mismatch');

  if (!driftedMigration) {
    return;
  }

  // Applied migrations must be immutable; checksum drift means a previously applied file was edited.
  throw new Error(
    `Applied migration was modified after execution: ${driftedMigration.name}. Create a new migration instead of editing history.`,
  );
}

async function applyMigration(client, migration) {
  // Each migration runs inside its own transaction so a failed SQL file cannot partially apply.
  await client.query('BEGIN');

  try {
    await client.query(migration.sql);
    await client.query(
      `
        INSERT INTO schema_migrations (name, checksum)
        VALUES ($1, $2)
      `,
      [migration.name, migration.checksum],
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {
      // Preserve the original migration error if rollback itself fails.
    });
    throw error;
  }
}

async function printMigrationStatus(client, migrationFiles) {
  const appliedMigrations = await getAppliedMigrations(client);
  const statusRows = buildStatusRows(migrationFiles, appliedMigrations);
  assertNoChecksumDrift(statusRows);
  console.table(statusRows);
}

async function runMigrations(client, migrationFiles) {
  await ensureSchemaMigrationsTable(client);

  const appliedMigrations = await getAppliedMigrations(client);
  const statusRows = buildStatusRows(migrationFiles, appliedMigrations);
  assertNoChecksumDrift(statusRows);

  const pendingMigrations = migrationFiles.filter(
    (migration) => !appliedMigrations.has(migration.name),
  );

  if (pendingMigrations.length === 0) {
    console.log('No pending migrations.');
    return;
  }

  for (const migration of pendingMigrations) {
    console.log(`Applying ${migration.name}...`);
    await applyMigration(client, migration);
  }

  console.log(`Applied ${pendingMigrations.length} migration(s).`);
}

async function main() {
  const migrationFiles = listMigrationFiles();
  const client = createDbClient();

  await client.connect();

  try {
    if (STATUS_MODE) {
      await printMigrationStatus(client, migrationFiles);
      return;
    }

    await runMigrations(client, migrationFiles);
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
