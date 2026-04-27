import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const { getSessionFromRequest } = vi.hoisted(() => ({
  getSessionFromRequest: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({
  getSessionFromRequest,
}));

import { proxy } from '@/proxy';

describe('proxy auth flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it('returns 401 without attempting its own refresh when the access session is missing', async () => {
    getSessionFromRequest.mockResolvedValueOnce(null);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const response = await proxy(
      new NextRequest('http://localhost:3000/api/sites', {
        headers: {
          cookie: 'refresh_token=still-valid-refresh-token',
        },
      }),
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: 'Unauthenticated' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('allows the request through when an access session is present', async () => {
    getSessionFromRequest.mockResolvedValueOnce({
      userId: 'user-1',
      email: 'admin@example.com',
      privilege: 'admin',
      tokenType: 'access',
      sid: 'session-1',
    });

    const response = await proxy(new NextRequest('http://localhost:3000/api/sites'));

    expect(response.status).toBe(200);
  });
});
