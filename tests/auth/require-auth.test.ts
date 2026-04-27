import { describe, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

const { getSession, validateActiveAccessSession } = vi.hoisted(() => ({
  getSession: vi.fn(),
  validateActiveAccessSession: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({
  getSession,
}));

vi.mock('@/lib/auth/session-lifecycle', () => ({
  validateActiveAccessSession,
}));

import { requireAuth } from '@/lib/require-auth';

describe('requireAuth', () => {
  it('returns 401 when no session cookie is present', async () => {
    getSession.mockResolvedValueOnce(null);

    const handler = requireAuth(async () =>
      NextResponse.json({ data: { ok: true } }),
    );

    const response = await handler(
      new NextRequest('http://localhost/api/protected'),
      { params: Promise.resolve({}) },
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: 'Unauthenticated' });
  });

  it('returns the session-upgrade message for legacy access tokens without sid', async () => {
    getSession.mockResolvedValueOnce({
      userId: 'user-1',
      email: 'admin@example.com',
      privilege: 'admin',
      tokenType: 'access',
    });
    validateActiveAccessSession.mockResolvedValueOnce({
      ok: false,
      reason: 'missing_session_id',
    });

    const handler = requireAuth(async () =>
      NextResponse.json({ data: { ok: true } }),
    );

    const response = await handler(
      new NextRequest('http://localhost/api/protected'),
      { params: Promise.resolve({}) },
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      error: 'Session upgrade required. Please sign in again.',
    });
  });

  it('returns 403 when the authenticated user lacks the required privilege', async () => {
    getSession.mockResolvedValueOnce({
      userId: 'user-1',
      email: 'inspector@example.com',
      privilege: 'inspector',
      tokenType: 'access',
      sid: 'session-1',
    });
    validateActiveAccessSession.mockResolvedValueOnce({
      ok: true,
      session: {
        userId: 'user-1',
        email: 'inspector@example.com',
        privilege: 'inspector',
        tokenType: 'access',
        sid: 'session-1',
      },
    });

    const handler = requireAuth(
      async () => NextResponse.json({ data: { ok: true } }),
      'admin',
    );

    const response = await handler(
      new NextRequest('http://localhost/api/protected'),
      { params: Promise.resolve({}) },
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: 'Forbidden' });
  });

  it('allows super admins through admin-protected handlers', async () => {
    getSession.mockResolvedValueOnce({
      userId: 'user-1',
      email: 'super-admin@example.com',
      privilege: 'super_admin',
      tokenType: 'access',
      sid: 'session-1',
    });
    validateActiveAccessSession.mockResolvedValueOnce({
      ok: true,
      session: {
        userId: 'user-1',
        email: 'super-admin@example.com',
        privilege: 'super_admin',
        tokenType: 'access',
        sid: 'session-1',
      },
    });

    const handler = requireAuth(
      async () => NextResponse.json({ data: { ok: true } }),
      'admin',
    );

    const response = await handler(
      new NextRequest('http://localhost/api/protected'),
      { params: Promise.resolve({}) },
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ data: { ok: true } });
  });
});
