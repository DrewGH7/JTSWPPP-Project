import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  AUTH_SESSION_LOST_EVENT,
  fetchWithSessionRefresh,
} from '@/lib/auth/client-session-refresh';
import { markClientLogoutRequested } from '@/lib/auth/logout-signal';

describe('fetchWithSessionRefresh', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();

    const localStorage = (() => {
      const store = new Map<string, string>();

      return {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value);
        },
        removeItem: (key: string) => {
          store.delete(key);
        },
      };
    })();

    vi.stubGlobal('window', {
      dispatchEvent: vi.fn(),
      localStorage,
    } as unknown as Window & typeof globalThis);
  });

  it('retries a protected request once after a successful refresh', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'Unauthenticated' }), {
          status: 401,
          headers: {
            'Content-Type': 'application/json',
          },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { success: true } }), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
          },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { items: [] } }), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
          },
        }),
      );

    vi.stubGlobal('fetch', fetchMock);

    const response = await fetchWithSessionRefresh('/api/sites', {
      method: 'GET',
      credentials: 'same-origin',
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/auth/refresh',
      expect.objectContaining({
        method: 'POST',
        credentials: 'same-origin',
      }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/api/sites',
      expect.objectContaining({
        method: 'GET',
        credentials: 'same-origin',
      }),
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ data: { items: [] } });
  });

  it('returns the original 401 when refresh fails', async () => {
    const originalUnauthorized = new Response(
      JSON.stringify({ error: 'Unauthenticated' }),
      {
        status: 401,
        headers: {
          'Content-Type': 'application/json',
        },
      },
    );

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(originalUnauthorized)
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'Invalid or expired refresh token' }), {
          status: 401,
          headers: {
            'Content-Type': 'application/json',
          },
        }),
      );

    vi.stubGlobal('fetch', fetchMock);

    const response = await fetchWithSessionRefresh('/api/sites', {
      method: 'GET',
      credentials: 'same-origin',
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const dispatchEvent = vi.mocked(window.dispatchEvent);
    expect(dispatchEvent).toHaveBeenCalledTimes(1);
    const sessionLostEvent = dispatchEvent.mock.calls[0]?.[0] as Event;
    expect(sessionLostEvent.type).toBe(AUTH_SESSION_LOST_EVENT);
    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: 'Unauthenticated' });
  });

  it('does not attempt refresh when a recent client logout was requested', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'Unauthenticated' }), {
        status: 401,
        headers: {
          'Content-Type': 'application/json',
        },
      }),
    );

    vi.stubGlobal('fetch', fetchMock);
    markClientLogoutRequested(1_000);
    vi.setSystemTime(new Date(1_500));

    const response = await fetchWithSessionRefresh('/api/auth/me', {
      method: 'GET',
      credentials: 'same-origin',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(401);
    expect(vi.mocked(window.dispatchEvent)).not.toHaveBeenCalled();
  });
});
