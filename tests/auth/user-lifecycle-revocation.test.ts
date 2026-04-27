import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const {
  actorSession,
  bcryptCompare,
  bcryptHash,
  canManageTargetRole,
  clearAuthCookies,
  mapBackendPrivilegeToRole,
  queryOne,
  revokeAllAuthSessionsForUser,
  withAuthSessionTransaction,
} = vi.hoisted(() => ({
  actorSession: {
    userId: 'user-1',
    email: 'admin@example.com',
    privilege: 'super_admin',
    sid: 'actor-session-1',
  },
  bcryptCompare: vi.fn(),
  bcryptHash: vi.fn(),
  canManageTargetRole: vi.fn(),
  clearAuthCookies: vi.fn(),
  mapBackendPrivilegeToRole: vi.fn(),
  queryOne: vi.fn(),
  revokeAllAuthSessionsForUser: vi.fn(),
  withAuthSessionTransaction: vi.fn(),
}));

vi.mock('bcryptjs', () => ({
  default: {
    compare: bcryptCompare,
    hash: bcryptHash,
  },
}));

vi.mock('@/lib/auth', () => ({
  clearAuthCookies,
}));

vi.mock('@/lib/auth/access', () => ({
  canManageTargetRole,
}));

vi.mock('@/lib/auth/backend-session', () => ({
  mapBackendPrivilegeToRole,
}));

vi.mock('@/lib/auth/session-store', () => ({
  revokeAllAuthSessionsForUser,
  withAuthSessionTransaction,
}));

vi.mock('@/lib/db', () => ({
  query: vi.fn(),
  queryOne,
}));

vi.mock('@/lib/require-auth', () => ({
  requireAuth: (handler: (...args: unknown[]) => Promise<Response>) =>
    async (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) =>
      handler(actorSession, req, ctx),
}));

import { PUT } from '@/app/api/users/[id]/route';

describe('PUT /api/users/[id] lifecycle revocation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    actorSession.userId = 'user-1';
    actorSession.email = 'admin@example.com';
    actorSession.privilege = 'super_admin';
    actorSession.sid = 'actor-session-1';
    mapBackendPrivilegeToRole.mockImplementation((privilege: string) => {
      const normalized = privilege.toLowerCase();
      if (normalized === 'super_admin') return 'super_admin';
      if (normalized === 'admin') return 'admin';
      if (normalized === 'inspector') return 'inspector';
      if (normalized === 'general_contractor') return 'general_contractor';
      throw new Error(`Unsupported privilege ${privilege}`);
    });
    canManageTargetRole.mockReturnValue(true);
  });

  it('revokes active sessions and clears cookies when a user changes their own password', async () => {
    actorSession.userId = 'user-1';
    queryOne.mockResolvedValueOnce({
      uuid: 'user-1',
      first_name: 'Admin',
      last_name: 'User',
      privilege: 'super_admin',
      created_at: '2026-03-01T00:00:00.000Z',
      sites_assigned: [],
      email: 'admin@example.com',
      disabled_at: null,
      pass: 'stored-password-hash',
    });
    bcryptCompare.mockResolvedValueOnce(true);
    bcryptHash.mockResolvedValueOnce('hashed-password');
    clearAuthCookies.mockReturnValueOnce([
      { name: 'auth_token', value: '', maxAge: 0, path: '/' },
      { name: 'refresh_token', value: '', maxAge: 0, path: '/' },
    ]);
    withAuthSessionTransaction.mockImplementationOnce(
      async (
        callback: (client: {
          query: (sql: string, values: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }>;
        }) => Promise<void>,
      ) =>
        callback({
          query: vi.fn().mockResolvedValue({
            rows: [
              {
                uuid: 'user-1',
                first_name: 'Admin',
                last_name: 'User',
                privilege: 'super_admin',
                created_at: '2026-03-01T00:00:00.000Z',
                sites_assigned: [],
                email: 'admin@example.com',
                disabled_at: null,
              },
            ],
          }),
        }),
    );

    const request = new NextRequest('http://localhost/api/users/user-1', {
      method: 'PUT',
      body: JSON.stringify({
        current_password: 'CurrentPassword123!',
        pass: 'Password123!',
      }),
      headers: {
        'content-type': 'application/json',
      },
    });

    const response = await PUT(request, {
      params: Promise.resolve({ id: 'user-1' }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.email).toBe('admin@example.com');
    expect(revokeAllAuthSessionsForUser).toHaveBeenCalledWith(
      'user-1',
      'password changed',
      expect.any(Object),
    );
    expect(response.cookies.get('auth_token')?.value).toBe('');
    expect(response.cookies.get('refresh_token')?.value).toBe('');
  });

  it('rejects self-service password changes when current_password is missing', async () => {
    actorSession.userId = 'user-1';
    queryOne.mockResolvedValueOnce({
      uuid: 'user-1',
      first_name: 'Admin',
      last_name: 'User',
      privilege: 'super_admin',
      created_at: '2026-03-01T00:00:00.000Z',
      sites_assigned: [],
      email: 'admin@example.com',
      disabled_at: null,
      pass: 'stored-password-hash',
    });

    const request = new NextRequest('http://localhost/api/users/user-1', {
      method: 'PUT',
      body: JSON.stringify({
        pass: 'Password123!',
      }),
      headers: {
        'content-type': 'application/json',
      },
    });

    const response = await PUT(request, {
      params: Promise.resolve({ id: 'user-1' }),
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: 'current_password is required to change your password.',
    });
    expect(revokeAllAuthSessionsForUser).not.toHaveBeenCalled();
  });

  it('rejects self-service password changes when current_password is incorrect', async () => {
    actorSession.userId = 'user-1';
    queryOne.mockResolvedValueOnce({
      uuid: 'user-1',
      first_name: 'Admin',
      last_name: 'User',
      privilege: 'super_admin',
      created_at: '2026-03-01T00:00:00.000Z',
      sites_assigned: [],
      email: 'admin@example.com',
      disabled_at: null,
      pass: 'stored-password-hash',
    });
    bcryptCompare.mockResolvedValueOnce(false);

    const request = new NextRequest('http://localhost/api/users/user-1', {
      method: 'PUT',
      body: JSON.stringify({
        current_password: 'WrongPassword123!',
        pass: 'Password123!',
      }),
      headers: {
        'content-type': 'application/json',
      },
    });

    const response = await PUT(request, {
      params: Promise.resolve({ id: 'user-1' }),
    });

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: 'Current password is incorrect.',
    });
    expect(revokeAllAuthSessionsForUser).not.toHaveBeenCalled();
  });

  it('revokes active sessions when an admin changes another user privilege', async () => {
    queryOne.mockResolvedValueOnce({
      uuid: 'user-2',
      first_name: 'Target',
      last_name: 'User',
      privilege: 'inspector',
      created_at: '2026-03-01T00:00:00.000Z',
      sites_assigned: [],
      email: 'target@example.com',
      disabled_at: null,
      pass: 'stored-password-hash',
    });
    withAuthSessionTransaction.mockImplementationOnce(async (callback: (client: { query: (sql: string, values: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }> }) => Promise<void>) =>
      callback({
        query: vi.fn().mockResolvedValue({
          rows: [
            {
              uuid: 'user-2',
              first_name: 'Target',
              last_name: 'User',
              privilege: 'admin',
              created_at: '2026-03-01T00:00:00.000Z',
              sites_assigned: [],
              email: 'target@example.com',
              disabled_at: null,
            },
          ],
        }),
      }),
    );

    const request = new NextRequest('http://localhost/api/users/user-2', {
      method: 'PUT',
      body: JSON.stringify({
        privilege: 'admin',
      }),
      headers: {
        'content-type': 'application/json',
      },
    });

    const response = await PUT(request, {
      params: Promise.resolve({ id: 'user-2' }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.privilege).toBe('admin');
    expect(revokeAllAuthSessionsForUser).toHaveBeenCalledWith(
      'user-2',
      'privilege changed',
      expect.any(Object),
    );
  });

  it('revokes active sessions when an admin disables a user account', async () => {
    queryOne.mockResolvedValueOnce({
      uuid: 'user-3',
      first_name: 'Disabled',
      last_name: 'Target',
      privilege: 'inspector',
      created_at: '2026-03-01T00:00:00.000Z',
      sites_assigned: [],
      email: 'disabled-target@example.com',
      disabled_at: null,
      pass: 'stored-password-hash',
    });
    withAuthSessionTransaction.mockImplementationOnce(async (callback: (client: { query: (sql: string, values: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }> }) => Promise<void>) =>
      callback({
        query: vi.fn().mockResolvedValue({
          rows: [
            {
              uuid: 'user-3',
              first_name: 'Disabled',
              last_name: 'Target',
              privilege: 'inspector',
              created_at: '2026-03-01T00:00:00.000Z',
              sites_assigned: [],
              email: 'disabled-target@example.com',
              disabled_at: '2026-03-12T00:00:00.000Z',
            },
          ],
        }),
      }),
    );

    const request = new NextRequest('http://localhost/api/users/user-3', {
      method: 'PUT',
      body: JSON.stringify({
        disabled: true,
      }),
      headers: {
        'content-type': 'application/json',
      },
    });

    const response = await PUT(request, {
      params: Promise.resolve({ id: 'user-3' }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.disabled_at).toBe('2026-03-12T00:00:00.000Z');
    expect(revokeAllAuthSessionsForUser).toHaveBeenCalledWith(
      'user-3',
      'account disabled',
      expect.any(Object),
    );
  });
});
