import { describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const {
  clearAuthCookies,
  verifyAccessToken,
  verifyRefreshToken,
  revokeAuthSession,
} = vi.hoisted(() => ({
  clearAuthCookies: vi.fn(),
  verifyAccessToken: vi.fn(),
  verifyRefreshToken: vi.fn(),
  revokeAuthSession: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({
  clearAuthCookies,
  verifyAccessToken,
  verifyRefreshToken,
}));

vi.mock('@/lib/auth/session-store', () => ({
  revokeAuthSession,
}));

import { POST } from '@/app/api/auth/logout/route';

describe('POST /api/auth/logout', () => {
  it('revokes only the current session and clears cookies', async () => {
    verifyRefreshToken.mockResolvedValueOnce({
      sid: 'session-1',
    });
    verifyAccessToken.mockResolvedValueOnce({
      sid: 'access-session-1',
    });
    clearAuthCookies.mockReturnValueOnce([
      { name: 'auth_token', value: '', maxAge: 0, path: '/' },
      { name: 'refresh_token', value: '', maxAge: 0, path: '/' },
    ]);

    const request = new NextRequest('http://localhost/api/auth/logout', {
      method: 'POST',
      headers: {
        cookie: 'auth_token=access-token; refresh_token=refresh-token',
      },
    });

    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.success).toBe(true);
    expect(revokeAuthSession).toHaveBeenCalledWith({
      sessionId: 'session-1',
      reason: 'user initiated logout',
    });
    expect(clearAuthCookies).toHaveBeenCalledTimes(1);
    expect(response.cookies.get('auth_token')?.value).toBe('');
    expect(response.cookies.get('refresh_token')?.value).toBe('');
  });
});
