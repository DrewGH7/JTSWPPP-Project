import { describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mockSession = {
  userId: 'user-1',
  email: 'admin@example.com',
  privilege: 'admin',
  sid: 'session-1',
};

const {
  clearAuthCookies,
  revokeAllAuthSessionsForUser,
} = vi.hoisted(() => ({
  clearAuthCookies: vi.fn(),
  revokeAllAuthSessionsForUser: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({
  clearAuthCookies,
}));

vi.mock('@/lib/auth/session-store', () => ({
  revokeAllAuthSessionsForUser,
}));

vi.mock('@/lib/require-auth', () => ({
  requireAuth: (handler: (...args: unknown[]) => Promise<Response>) =>
    async (req: NextRequest) => handler(mockSession, req, { params: Promise.resolve({}) }),
}));

import { POST } from '@/app/api/auth/logout-all/route';

describe('POST /api/auth/logout-all', () => {
  it('revokes all active sessions for the current user and clears cookies', async () => {
    clearAuthCookies.mockReturnValueOnce([
      { name: 'auth_token', value: '', maxAge: 0, path: '/' },
      { name: 'refresh_token', value: '', maxAge: 0, path: '/' },
    ]);

    const request = new NextRequest('http://localhost/api/auth/logout-all', {
      method: 'POST',
    });

    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.success).toBe(true);
    expect(revokeAllAuthSessionsForUser).toHaveBeenCalledWith(
      'user-1',
      'user initiated logout from all devices',
    );
    expect(response.cookies.get('auth_token')?.value).toBe('');
    expect(response.cookies.get('refresh_token')?.value).toBe('');
  });
});
