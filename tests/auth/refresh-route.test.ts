import { describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const {
  clearAuthCookies,
  createAccessCookie,
  createRefreshCookie,
  refreshAuthSession,
} = vi.hoisted(() => ({
  clearAuthCookies: vi.fn(),
  createAccessCookie: vi.fn(),
  createRefreshCookie: vi.fn(),
  refreshAuthSession: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({
  clearAuthCookies,
  createAccessCookie,
  createRefreshCookie,
}));

vi.mock('@/lib/auth/session-lifecycle', () => ({
  refreshAuthSession,
}));

import { POST } from '@/app/api/auth/refresh/route';

describe('POST /api/auth/refresh', () => {
  it('returns a distinct replay message and clears cookies when refresh token reuse is detected', async () => {
    clearAuthCookies.mockReturnValueOnce([
      { name: 'auth_token', value: '', maxAge: 0, path: '/' },
      { name: 'refresh_token', value: '', maxAge: 0, path: '/' },
    ]);
    refreshAuthSession.mockResolvedValueOnce({
      ok: false,
      reason: 'refresh_token_reuse_detected',
    });

    const request = new NextRequest('http://localhost/api/auth/refresh', {
      method: 'POST',
      headers: {
        cookie: 'refresh_token=rotated-token',
      },
    });

    const response = await POST(request);

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      error: 'Session revoked due to refresh token reuse. Please sign in again.',
    });
    expect(clearAuthCookies).toHaveBeenCalledTimes(1);
  });

  it('preserves rememberSession when issuing rotated cookies', async () => {
    refreshAuthSession.mockResolvedValueOnce({
      ok: true,
      sessionId: 'session-1',
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      refreshExpiresAt: new Date('2026-04-11T00:00:00.000Z'),
      rememberSession: true,
      identity: {
        userId: 'user-1',
        email: 'admin@example.com',
        privilege: 'admin',
        sid: 'session-1',
      },
    });
    createAccessCookie.mockReturnValueOnce({
      name: 'auth_token',
      value: 'access-token',
      httpOnly: true,
      path: '/',
      maxAge: 900,
    });
    createRefreshCookie.mockReturnValueOnce({
      name: 'refresh_token',
      value: 'refresh-token',
      httpOnly: true,
      path: '/',
      maxAge: 2_592_000,
    });

    const request = new NextRequest('http://localhost/api/auth/refresh', {
      method: 'POST',
      headers: {
        cookie: 'refresh_token=current-token',
      },
    });

    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.success).toBe(true);
    expect(createRefreshCookie).toHaveBeenCalledWith('refresh-token', true);
  });
});
