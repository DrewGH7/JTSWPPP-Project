import { SignJWT, jwtVerify, type JWTPayload } from 'jose';
import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';

// ─── Config ──────────────────────────────────────────────────────────────────

/** Lazily resolved so Next.js build-time static analysis doesn't throw. */
function getSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET environment variable is not set. Add it to .env.local');
  }
  return new TextEncoder().encode(secret);
}
const ACCESS_COOKIE_NAME = 'auth_token';
const REFRESH_COOKIE_NAME = 'refresh_token';
const LIVE_STREAM_COOKIE_NAME = 'live_stream_token';
const ACCESS_TTL = '15m';      // short-lived access token
export const ACCESS_COOKIE_MAX_AGE_SECONDS = 60 * 15;
export const DEFAULT_REFRESH_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;
export const REMEMBER_REFRESH_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
export const LIVE_STREAM_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 2;

// Refresh-token TTL is the server-side source of truth for "remember me" session duration.
function getRefreshTokenTtl(rememberSession: boolean): string {
  return rememberSession ? '30d' : '7d';
}

// Cookie lifetime must match the JWT/session expiry so browser state and DB state age out consistently.
export function getRefreshCookieMaxAgeSeconds(rememberSession: boolean): number {
  return rememberSession
    ? REMEMBER_REFRESH_COOKIE_MAX_AGE_SECONDS
    : DEFAULT_REFRESH_COOKIE_MAX_AGE_SECONDS;
}

// ─── Token payload shape ─────────────────────────────────────────────────────

export type TokenType = 'access' | 'refresh' | 'stream';

export interface AuthIdentity {
  userId: string;
  email: string;
  privilege: string;
  // `sid` is optional during rollout so existing sessions remain readable until re-login.
  sid?: string;
}

export interface SessionPayload extends JWTPayload, AuthIdentity {
  tokenType: TokenType;
}

export interface LiveStreamIdentity {
  userId: string;
  siteId: string;
  cameraId: string;
  sid?: string;
}

export interface LiveStreamPayload extends JWTPayload, LiveStreamIdentity {
  tokenType: 'stream';
}

// ─── Sign tokens ─────────────────────────────────────────────────────────────

async function signToken<T extends object>(
  payload: T,
  tokenType: TokenType,
  ttl: string,
) {
  return new SignJWT({ ...payload, tokenType })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(ttl)
    .sign(getSecret());
}

export async function signAccessToken(payload: AuthIdentity) {
  return signToken(payload, 'access', ACCESS_TTL);
}

export async function signRefreshToken(
  payload: AuthIdentity,
  rememberSession = false,
) {
  // "Remember me" extends refresh lifetime only; access JWTs stay short-lived either way.
  return signToken(payload, 'refresh', getRefreshTokenTtl(rememberSession));
}

export async function signLiveStreamToken(payload: LiveStreamIdentity) {
  return signToken(payload, 'stream', `${LIVE_STREAM_COOKIE_MAX_AGE_SECONDS}s`);
}

// ─── Verify tokens ────────────────────────────────────────────────────────────

async function verifyTokenByType(
  token: string,
  expectedType: TokenType,
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret());
    const sessionPayload = payload as SessionPayload;
    if (sessionPayload.tokenType !== expectedType) {
      return null;
    }
    return sessionPayload;
  } catch {
    return null;
  }
}

export async function verifyAccessToken(token: string): Promise<SessionPayload | null> {
  return verifyTokenByType(token, 'access');
}

export async function verifyRefreshToken(token: string): Promise<SessionPayload | null> {
  return verifyTokenByType(token, 'refresh');
}

export async function verifyLiveStreamToken(
  token: string,
): Promise<LiveStreamPayload | null> {
  return verifyTokenByType(token, 'stream') as Promise<LiveStreamPayload | null>;
}

// ─── Cookie helpers ───────────────────────────────────────────────────────────

const isProduction = process.env.NODE_ENV === 'production';

export function createAccessCookie(token: string) {
  return {
    name: ACCESS_COOKIE_NAME,
    value: token,
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: ACCESS_COOKIE_MAX_AGE_SECONDS,
  };
}

export function createRefreshCookie(
  token: string,
  rememberSession = false,
) {
  return {
    name: REFRESH_COOKIE_NAME,
    value: token,
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax' as const,
    // Sent to all app routes so middleware can refresh access tokens transparently.
    path: '/',
    maxAge: getRefreshCookieMaxAgeSeconds(rememberSession),
  };
}

export function createLiveStreamCookie(token: string) {
  return {
    name: LIVE_STREAM_COOKIE_NAME,
    value: token,
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax' as const,
    path: '/api/cameras/',
    maxAge: LIVE_STREAM_COOKIE_MAX_AGE_SECONDS,
  };
}

export function clearAuthCookies() {
  return [
    { name: ACCESS_COOKIE_NAME, value: '', maxAge: 0, path: '/' },
    { name: REFRESH_COOKIE_NAME, value: '', maxAge: 0, path: '/' },
    { name: LIVE_STREAM_COOKIE_NAME, value: '', maxAge: 0, path: '/api/cameras/' },
  ];
}

// ─── Get session (server components & route handlers) ─────────────────────────

/** Use inside Server Components, Route Handlers, and Server Actions */
export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ACCESS_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifyAccessToken(token);
}

/** Use inside middleware (reads from request directly) */
export async function getSessionFromRequest(req: NextRequest): Promise<SessionPayload | null> {
  const token = req.cookies.get(ACCESS_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifyAccessToken(token);
}
