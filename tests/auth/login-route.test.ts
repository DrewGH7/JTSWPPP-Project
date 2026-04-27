import { describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const {
  queryOne,
  issueAuthSession,
  getRequestSessionMetadata,
  createAccessCookie,
  createRefreshCookie,
  compare,
} = vi.hoisted(() => ({
  queryOne: vi.fn(),
  issueAuthSession: vi.fn(),
  getRequestSessionMetadata: vi.fn(),
  createAccessCookie: vi.fn(),
  createRefreshCookie: vi.fn(),
  compare: vi.fn(),
}));

vi.mock('@/lib/db', () => ({
  queryOne,
}));

vi.mock('@/lib/auth', () => ({
  createAccessCookie,
  createRefreshCookie,
}));

vi.mock('@/lib/auth/session-lifecycle', () => ({
  getRequestSessionMetadata,
  issueAuthSession,
}));

vi.mock('bcryptjs', () => ({
  default: {
    compare,
  },
}));

import { POST } from '@/app/api/auth/login/route';

describe('POST /api/auth/login', () => {
  it('rejects disabled accounts before issuing a new session', async () => {
    queryOne.mockResolvedValueOnce({
      uuid: 'user-1',
      email: 'disabled@example.com',
      pass: 'hashed-password',
      privilege: 'admin',
      first_name: 'Disabled',
      last_name: 'User',
      disabled_at: '2026-03-10T00:00:00.000Z',
    });
    compare.mockResolvedValueOnce(true);

    const request = new NextRequest('http://localhost/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'disabled@example.com',
        password: 'Password123!',
        remember: true,
      }),
      headers: {
        'content-type': 'application/json',
      },
    });

    const response = await POST(request);

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: 'Account is disabled',
    });
    expect(issueAuthSession).not.toHaveBeenCalled();
  });

  it('forwards remember intent into session issuance and refresh cookie creation', async () => {
    queryOne.mockResolvedValueOnce({
      uuid: 'user-1',
      email: 'admin@example.com',
      pass: 'hashed-password',
      privilege: 'admin',
      first_name: 'Admin',
      last_name: 'User',
      disabled_at: null,
    });
    compare.mockResolvedValueOnce(true);
    getRequestSessionMetadata.mockReturnValueOnce({
      userAgent: 'Vitest',
      ipAddress: '127.0.0.1',
    });
    issueAuthSession.mockResolvedValueOnce({
      sessionId: 'session-1',
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      refreshExpiresAt: new Date('2026-04-11T00:00:00.000Z'),
      rememberSession: true,
    });
    createAccessCookie.mockReturnValueOnce({
      name: 'auth_token',
      value: 'access-token',
      path: '/',
      httpOnly: true,
      maxAge: 900,
    });
    createRefreshCookie.mockReturnValueOnce({
      name: 'refresh_token',
      value: 'refresh-token',
      path: '/',
      httpOnly: true,
      maxAge: 2_592_000,
    });

    const request = new NextRequest('http://localhost/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'admin@example.com',
        password: 'Password123!',
        remember: true,
      }),
      headers: {
        'content-type': 'application/json',
      },
    });

    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.user.email).toBe('admin@example.com');
    expect(issueAuthSession).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        rememberSession: true,
      }),
    );
    expect(createRefreshCookie).toHaveBeenCalledWith('refresh-token', true);
  });
});
