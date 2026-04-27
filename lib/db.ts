import { Pool, type PoolClient } from 'pg';

// Reuse the pool across hot-reloads in development
declare global {
  var _pgPool: Pool | undefined;
}

function createPool(): Pool {
  const connectionString = process.env.DATABASE_URL?.trim();

  return new Pool({
    connectionString,
    // Optionally set individual params if DATABASE_URL is not used:
    // host: process.env.PGHOST,
    // port: Number(process.env.PGPORT) || 5432,
    // database: process.env.PGDATABASE,
    // user: process.env.PGUSER,
    // password: process.env.PGPASSWORD,
    ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 2_000,
  });
}

// In development, reuse pool between Next.js hot reloads
export const pool: Pool =
  process.env.NODE_ENV === 'production'
    ? createPool()
    : (global._pgPool ??= createPool());

export async function query<T = Record<string, unknown>>(
  text: string,
  params?: unknown[],
): Promise<T[]> {
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error(
      'DATABASE_URL is not set. Add it to .env.local before using backend auth routes.',
    );
  }

  const client = await pool.connect();
  try {
    const result = await client.query(text, params);
    return result.rows as T[];
  } finally {
    client.release();
  }
}

export async function queryOne<T = Record<string, unknown>>(
  text: string,
  params?: unknown[],
): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows[0] ?? null;
}

// Wraps related mutations in a single transaction so workflow writes stay atomic.
export async function withDbTransaction<T>(
  callback: (client: PoolClient) => Promise<T>,
): Promise<T> {
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error(
      'DATABASE_URL is not set. Add it to .env.local before using backend routes.',
    );
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {
      // Preserve the original mutation error if rollback itself fails.
    });
    throw error;
  } finally {
    client.release();
  }
}
