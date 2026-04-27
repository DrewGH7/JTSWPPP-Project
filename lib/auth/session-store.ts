import { randomUUID } from 'crypto';
import type { PoolClient } from 'pg';

import { pool } from '@/lib/db';

import type {
  AuthSessionRow,
  CreateAuthSessionInput,
  RevokeAuthSessionInput,
  RotateAuthSessionInput,
} from '@/lib/auth/session-types';

type SessionQueryExecutor = PoolClient | typeof pool;

// Resolves queries to either the shared pool or an existing transaction client.
function getQueryExecutor(client?: PoolClient): SessionQueryExecutor {
  return client ?? pool;
}

export function buildSessionId(): string {
  // Session ids are issued server-side so revocation can target a single login/device reliably.
  return randomUUID();
}

export function isAuthSessionExpired(
  session: Pick<AuthSessionRow, 'expires_at'>,
  referenceDate: Date = new Date(),
): boolean {
  return new Date(session.expires_at).getTime() <= referenceDate.getTime();
}

// Revocation state is stored explicitly so sessions can be killed before their natural expiry.
export function isAuthSessionRevoked(
  session: Pick<AuthSessionRow, 'revoked_at'>,
): boolean {
  return Boolean(session.revoked_at);
}

// Active means the row is neither revoked nor past its server-side expiry threshold.
export function isAuthSessionActive(
  session: Pick<AuthSessionRow, 'expires_at' | 'revoked_at'>,
  referenceDate: Date = new Date(),
): boolean {
  return !isAuthSessionRevoked(session) && !isAuthSessionExpired(session, referenceDate);
}

// Wraps session mutations in a transaction so rotation/revocation logic can stay atomic.
export async function withAuthSessionTransaction<T>(
  callback: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {
      // Swallow rollback failures so the original auth/session error is preserved.
    });
    throw error;
  } finally {
    client.release();
  }
}

export async function createAuthSession(
  input: CreateAuthSessionInput,
  client?: PoolClient,
): Promise<AuthSessionRow> {
  const executor = getQueryExecutor(client);

  // A session row is created at login/signup so refresh, logout, and logout-all have a server record to control.
  const result = await executor.query<AuthSessionRow>(
    `INSERT INTO auth_sessions (
       id,
       user_id,
       refresh_token_hash,
       token_family_id,
       user_agent,
       ip_address,
       remember_session,
       expires_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING
       id,
       user_id,
       refresh_token_hash,
       token_family_id,
       replaced_by_session_id,
       user_agent,
       ip_address,
       remember_session,
       created_at,
       last_used_at,
       expires_at,
       revoked_at,
       revoked_reason`,
    [
      input.sessionId,
      input.userId,
      input.refreshTokenHash,
      input.tokenFamilyId ?? input.sessionId,
      input.userAgent ?? null,
      input.ipAddress ?? null,
      input.rememberSession,
      input.expiresAt.toISOString(),
    ],
  );

  return result.rows[0];
}

// Loads a session row by sid for auth checks, refresh rotation, and revocation decisions.
export async function getAuthSessionById(
  sessionId: string,
  client?: PoolClient,
): Promise<AuthSessionRow | null> {
  const executor = getQueryExecutor(client);
  const result = await executor.query<AuthSessionRow>(
    `SELECT
       id,
       user_id,
       refresh_token_hash,
       token_family_id,
       replaced_by_session_id,
       user_agent,
       ip_address,
       remember_session,
       created_at,
       last_used_at,
       expires_at,
       revoked_at,
       revoked_reason
     FROM auth_sessions
     WHERE id = $1`,
    [sessionId],
  );

  return result.rows[0] ?? null;
}

// Convenience wrapper for call sites that only care about currently valid sessions.
export async function getActiveAuthSessionById(
  sessionId: string,
  client?: PoolClient,
): Promise<AuthSessionRow | null> {
  const session = await getAuthSessionById(sessionId, client);
  return session && isAuthSessionActive(session) ? session : null;
}

export async function getAuthSessionByIdForUpdate(
  sessionId: string,
  client: PoolClient,
): Promise<AuthSessionRow | null> {
  // Refresh rotation locks the row to prevent two concurrent refresh requests from racing the token update.
  const result = await client.query<AuthSessionRow>(
    `SELECT
       id,
       user_id,
       refresh_token_hash,
       token_family_id,
       replaced_by_session_id,
       user_agent,
       ip_address,
       remember_session,
       created_at,
       last_used_at,
       expires_at,
       revoked_at,
       revoked_reason
     FROM auth_sessions
     WHERE id = $1
     FOR UPDATE`,
    [sessionId],
  );

  return result.rows[0] ?? null;
}

export async function rotateAuthSession(
  input: RotateAuthSessionInput,
  client?: PoolClient,
): Promise<AuthSessionRow | null> {
  const executor = getQueryExecutor(client);

  // Rotation updates the current valid refresh secret in place so the session id stays stable.
  const result = await executor.query<AuthSessionRow>(
    `UPDATE auth_sessions
     SET
       refresh_token_hash = $2,
       last_used_at = now(),
       expires_at = $3
     WHERE id = $1
     RETURNING
       id,
       user_id,
       refresh_token_hash,
       token_family_id,
       replaced_by_session_id,
       user_agent,
       ip_address,
       remember_session,
       created_at,
       last_used_at,
       expires_at,
       revoked_at,
       revoked_reason`,
    [input.sessionId, input.refreshTokenHash, input.expiresAt.toISOString()],
  );

  return result.rows[0] ?? null;
}

// Updates last-used metadata without changing token state, useful for future audit/reporting paths.
export async function touchAuthSession(
  sessionId: string,
  client?: PoolClient,
): Promise<void> {
  const executor = getQueryExecutor(client);
  await executor.query(
    `UPDATE auth_sessions
     SET last_used_at = now()
     WHERE id = $1`,
    [sessionId],
  );
}

export async function revokeAuthSession(
  input: RevokeAuthSessionInput,
  client?: PoolClient,
): Promise<void> {
  const executor = getQueryExecutor(client);

  // Revocation is idempotent so repeated logout/revoke calls do not overwrite earlier forensic data.
  await executor.query(
    `UPDATE auth_sessions
     SET
       revoked_at = COALESCE(revoked_at, now()),
       revoked_reason = COALESCE(revoked_reason, $2)
     WHERE id = $1`,
    [input.sessionId, input.reason],
  );
}

export async function revokeAllAuthSessionsForUser(
  userId: string,
  reason: string,
  client?: PoolClient,
): Promise<void> {
  const executor = getQueryExecutor(client);

  // Bulk revocation supports security events such as logout-all, password resets, and privilege downgrades.
  await executor.query(
    `UPDATE auth_sessions
     SET
       revoked_at = COALESCE(revoked_at, now()),
       revoked_reason = COALESCE(revoked_reason, $2)
     WHERE user_id = $1
       AND revoked_at IS NULL`,
    [userId, reason],
  );
}

export async function revokeAuthSessionFamily(
  tokenFamilyId: string,
  reason: string,
  client?: PoolClient,
): Promise<void> {
  const executor = getQueryExecutor(client);

  // Replay detection should kill the full refresh lineage so a stolen older token cannot keep probing the family.
  await executor.query(
    `UPDATE auth_sessions
     SET
       revoked_at = COALESCE(revoked_at, now()),
       revoked_reason = COALESCE(revoked_reason, $2)
     WHERE token_family_id = $1
       AND revoked_at IS NULL`,
    [tokenFamilyId, reason],
  );
}
