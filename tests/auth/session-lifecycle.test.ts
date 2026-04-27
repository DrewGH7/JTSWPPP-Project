import { describe, expect, it, vi } from 'vitest';

const {
  verifyRefreshToken,
  signAccessToken,
  signRefreshToken,
  getRefreshCookieMaxAgeSeconds,
  getAuthSessionByIdForUpdate,
  withAuthSessionTransaction,
  isAuthSessionActive,
  revokeAuthSession,
  revokeAuthSessionFamily,
  rotateAuthSession,
  getAuthSessionById,
  createAuthSession,
  buildSessionId,
  hashRefreshToken,
  verifyRefreshTokenHash,
} = vi.hoisted(() => ({
  verifyRefreshToken: vi.fn(),
  signAccessToken: vi.fn(),
  signRefreshToken: vi.fn(),
  getRefreshCookieMaxAgeSeconds: vi.fn(),
  getAuthSessionByIdForUpdate: vi.fn(),
  withAuthSessionTransaction: vi.fn(),
  isAuthSessionActive: vi.fn(),
  revokeAuthSession: vi.fn(),
  revokeAuthSessionFamily: vi.fn(),
  rotateAuthSession: vi.fn(),
  getAuthSessionById: vi.fn(),
  createAuthSession: vi.fn(),
  buildSessionId: vi.fn(),
  hashRefreshToken: vi.fn(),
  verifyRefreshTokenHash: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({
  verifyRefreshToken,
  signAccessToken,
  signRefreshToken,
  getRefreshCookieMaxAgeSeconds,
}));

vi.mock('@/lib/auth/session-store', () => ({
  buildSessionId,
  createAuthSession,
  getAuthSessionById,
  getAuthSessionByIdForUpdate,
  isAuthSessionActive,
  revokeAuthSession,
  revokeAuthSessionFamily,
  rotateAuthSession,
  withAuthSessionTransaction,
}));

vi.mock('@/lib/auth/token-hashing', () => ({
  hashRefreshToken,
  verifyRefreshTokenHash,
}));

import {
  issueAuthSession,
  refreshAuthSession,
} from '@/lib/auth/session-lifecycle';

describe('session lifecycle', () => {
  it('revokes the full token family when a rotated refresh token is reused', async () => {
    verifyRefreshToken.mockResolvedValueOnce({
      userId: 'user-1',
      email: 'admin@example.com',
      privilege: 'admin',
      sid: 'session-1',
    });
    withAuthSessionTransaction.mockImplementationOnce(async (callback) =>
      callback({}),
    );
    getAuthSessionByIdForUpdate.mockResolvedValueOnce({
      id: 'session-1',
      user_id: 'user-1',
      refresh_token_hash: 'stored-hash',
      token_family_id: 'family-1',
      replaced_by_session_id: null,
      user_agent: null,
      ip_address: null,
      remember_session: false,
      created_at: '2026-03-01T00:00:00.000Z',
      last_used_at: '2026-03-01T00:00:00.000Z',
      expires_at: '2026-03-10T00:00:00.000Z',
      revoked_at: null,
      revoked_reason: null,
    });
    isAuthSessionActive.mockReturnValueOnce(true);
    verifyRefreshTokenHash.mockReturnValueOnce(false);

    const result = await refreshAuthSession('reused-token');

    expect(result).toEqual({
      ok: false,
      reason: 'refresh_token_reuse_detected',
    });
    expect(revokeAuthSessionFamily).toHaveBeenCalledWith(
      'family-1',
      'refresh token replay detected',
      {},
    );
  });

  it('preserves rememberSession when issuing a new DB-backed session', async () => {
    buildSessionId.mockReturnValueOnce('session-1');
    getRefreshCookieMaxAgeSeconds.mockReturnValueOnce(2_592_000);
    signAccessToken.mockResolvedValueOnce('access-token');
    signRefreshToken.mockResolvedValueOnce('refresh-token');
    hashRefreshToken.mockReturnValueOnce('hashed-refresh-token');
    createAuthSession.mockResolvedValueOnce({
      id: 'session-1',
    });

    const result = await issueAuthSession({
      userId: 'user-1',
      email: 'admin@example.com',
      privilege: 'admin',
      rememberSession: true,
      userAgent: 'Vitest',
      ipAddress: '127.0.0.1',
    });

    expect(signRefreshToken).toHaveBeenCalledWith(
      expect.objectContaining({
        sid: 'session-1',
      }),
      true,
    );
    expect(createAuthSession).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: 'session-1',
        rememberSession: true,
      }),
    );
    expect(result.rememberSession).toBe(true);
  });
});
