import type { NextRequest } from 'next/server';

import {
  getRefreshCookieMaxAgeSeconds,
  signAccessToken,
  signRefreshToken,
  type AuthIdentity,
  type SessionPayload,
  verifyRefreshToken,
} from '@/lib/auth';
import {
  buildSessionId,
  createAuthSession,
  getAuthSessionById,
  getAuthSessionByIdForUpdate,
  isAuthSessionActive,
  revokeAuthSession,
  revokeAuthSessionFamily,
  rotateAuthSession,
  withAuthSessionTransaction,
} from '@/lib/auth/session-store';
import { hashRefreshToken, verifyRefreshTokenHash } from '@/lib/auth/token-hashing';

// Captures request metadata that is useful for session auditability and future device-management features.
export interface RequestSessionMetadata {
  userAgent: string | null;
  ipAddress: string | null;
}

// Input required to mint a new DB-backed auth session and its initial access/refresh tokens.
export interface IssueAuthSessionInput extends AuthIdentity {
  rememberSession?: boolean;
  userAgent?: string | null;
  ipAddress?: string | null;
}

// Returned token bundle after login/signup session issuance.
export interface IssuedAuthSession {
  sessionId: string;
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
  rememberSession: boolean;
}

// Refresh validation returns either a rotated token bundle or a typed failure reason for the caller.
export type RefreshAuthSessionResult =
  | {
      ok: true;
      sessionId: string;
      accessToken: string;
      refreshToken: string;
      refreshExpiresAt: Date;
      rememberSession: boolean;
      identity: AuthIdentity;
    }
  | {
      ok: false;
      reason:
        | 'invalid_refresh_token'
        | 'missing_session_id'
        | 'session_not_found'
        | 'session_inactive'
        | 'session_subject_mismatch'
        | 'refresh_token_reuse_detected';
    };

// Access-session validation keeps protected routes aligned with current DB session state.
export type ActiveAccessSessionResult =
  | {
      ok: true;
      session: SessionPayload;
    }
  | {
      ok: false;
      reason:
        | 'missing_session_id'
        | 'session_not_found'
        | 'session_inactive'
        | 'session_subject_mismatch';
    };

// Extracts stable request metadata without tying session logic to the full NextRequest object shape.
export function getRequestSessionMetadata(
  req: Pick<NextRequest, 'headers'>,
): RequestSessionMetadata {
  const forwardedFor = req.headers.get('x-forwarded-for');
  const realIp = req.headers.get('x-real-ip');
  const ipAddress = forwardedFor?.split(',')[0]?.trim() || realIp?.trim() || null;

  return {
    userAgent: req.headers.get('user-agent')?.trim() || null,
    ipAddress,
  };
}

// Derives the DB/cookie refresh expiry so "remember me" and default sessions expire consistently.
export function getRefreshSessionExpiryDate(
  rememberSession = false,
  referenceDate: Date = new Date(),
): Date {
  const expiresAt = new Date(referenceDate);
  // The DB expiry mirrors refresh-cookie lifetime so revocation and expiry decisions stay server-authoritative.
  expiresAt.setSeconds(
    expiresAt.getSeconds() + getRefreshCookieMaxAgeSeconds(rememberSession),
  );
  return expiresAt;
}

// Creates a new session row and signs the first access/refresh token pair for login or signup.
export async function issueAuthSession(
  input: IssueAuthSessionInput,
): Promise<IssuedAuthSession> {
  const sessionId = buildSessionId();
  const rememberSession = input.rememberSession ?? false;
  const refreshExpiresAt = getRefreshSessionExpiryDate(rememberSession);
  const identity: AuthIdentity = {
    userId: input.userId,
    email: input.email,
    privilege: input.privilege,
    sid: sessionId,
  };

  // Tokens are signed before persistence so the session row can store only a hash of the live token.
  const [accessToken, refreshToken] = await Promise.all([
    signAccessToken(identity),
    signRefreshToken(identity, rememberSession),
  ]);

  await createAuthSession({
    sessionId,
    userId: input.userId,
    refreshTokenHash: hashRefreshToken(refreshToken),
    expiresAt: refreshExpiresAt,
    rememberSession,
    userAgent: input.userAgent ?? null,
    ipAddress: input.ipAddress ?? null,
  });

  return {
    sessionId,
    accessToken,
    refreshToken,
    refreshExpiresAt,
    rememberSession,
  };
}

// Validates, rotates, and reissues a refresh-backed session while preserving its remember lifetime.
export async function refreshAuthSession(
  refreshToken: string,
): Promise<RefreshAuthSessionResult> {
  const payload = await verifyRefreshToken(refreshToken);

  if (!payload) {
    return { ok: false, reason: 'invalid_refresh_token' };
  }

  if (!payload.sid) {
    // Legacy refresh JWTs without `sid` cannot be upgraded safely into the DB-backed session model.
    return { ok: false, reason: 'missing_session_id' };
  }

  return withAuthSessionTransaction(async (client) => {
    const session = await getAuthSessionByIdForUpdate(payload.sid!, client);

    if (!session) {
      return { ok: false, reason: 'session_not_found' } as const;
    }

    if (!isAuthSessionActive(session)) {
      return { ok: false, reason: 'session_inactive' } as const;
    }

    if (session.user_id !== payload.userId) {
      // A subject mismatch indicates the JWT and DB session no longer describe the same principal.
      await revokeAuthSession(
        {
          sessionId: session.id,
          reason: 'session subject mismatch',
        },
        client,
      );

      return { ok: false, reason: 'session_subject_mismatch' } as const;
    }

    if (!verifyRefreshTokenHash(refreshToken, session.refresh_token_hash)) {
      // A rotated refresh token being presented again indicates likely replay or token theft.
      // Revoke the full token family so the currently active browser must re-authenticate too.
      await revokeAuthSessionFamily(
        session.token_family_id,
        'refresh token replay detected',
        client,
      );

      return { ok: false, reason: 'refresh_token_reuse_detected' } as const;
    }

    const rememberSession = session.remember_session;
    const refreshExpiresAt = getRefreshSessionExpiryDate(rememberSession);
    const identity: AuthIdentity = {
      userId: payload.userId,
      email: payload.email,
      privilege: payload.privilege,
      sid: session.id,
    };

    const [newAccessToken, newRefreshToken] = await Promise.all([
      signAccessToken(identity),
      signRefreshToken(identity, rememberSession),
    ]);

    await rotateAuthSession(
      {
        sessionId: session.id,
        refreshTokenHash: hashRefreshToken(newRefreshToken),
        expiresAt: refreshExpiresAt,
      },
      client,
    );

    return {
      ok: true,
      sessionId: session.id,
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
      refreshExpiresAt,
      rememberSession,
      identity,
    } as const;
  });
}

// Confirms that an access JWT still maps to an active server-side session before protected handlers proceed.
export async function validateActiveAccessSession(
  session: SessionPayload,
): Promise<ActiveAccessSessionResult> {
  if (!session.sid) {
    // Access JWTs without `sid` belong to the pre-session-table rollout and must be re-issued.
    return { ok: false, reason: 'missing_session_id' };
  }

  const authSession = await getAuthSessionById(session.sid);

  if (!authSession) {
    return { ok: false, reason: 'session_not_found' };
  }

  // Access JWTs remain short-lived, but revoked sessions must still fail immediately on protected routes.
  if (!isAuthSessionActive(authSession)) {
    return { ok: false, reason: 'session_inactive' };
  }

  if (authSession.user_id !== session.userId) {
    // Revoke mismatched rows defensively because the token and stored session no longer describe the same user.
    await revokeAuthSession({
      sessionId: authSession.id,
      reason: 'session subject mismatch',
    });

    return { ok: false, reason: 'session_subject_mismatch' };
  }

  return {
    ok: true,
    session,
  };
}

// Rebuilds the access-session payload shape used by middleware after a successful refresh response.
export function buildSessionFromIdentity(identity: AuthIdentity): SessionPayload {
  return {
    ...identity,
    // Middleware consumes the same identity shape when refresh succeeds through the route handler path.
    tokenType: 'access',
  };
}
