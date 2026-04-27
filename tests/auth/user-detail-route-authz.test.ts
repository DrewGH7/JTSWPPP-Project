import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const {
  actorSession,
  clearAuthCookies,
  canManageTargetRole,
  companyIdOne,
  companyIdTwo,
  seededCompanyId,
  compare,
  hash,
  mapBackendPrivilegeToRole,
  query,
  queryOne,
  revokeAllAuthSessionsForUser,
  withAuthSessionTransaction,
} = vi.hoisted(() => ({
  actorSession: {
    userId: 'user-1',
    email: 'admin@example.com',
    privilege: 'admin',
    sid: 'actor-session-1',
  },
  companyIdOne: '11111111-1111-4111-8111-111111111111',
  companyIdTwo: '22222222-2222-4222-8222-222222222222',
  seededCompanyId: 'a1b2c3d4-0000-0000-0000-000000000001',
  clearAuthCookies: vi.fn(),
  canManageTargetRole: vi.fn(),
  compare: vi.fn(),
  hash: vi.fn(),
  mapBackendPrivilegeToRole: vi.fn(),
  query: vi.fn(),
  queryOne: vi.fn(),
  revokeAllAuthSessionsForUser: vi.fn(),
  withAuthSessionTransaction: vi.fn(),
}));

vi.mock('bcryptjs', () => ({
  default: {
    compare,
    hash,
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
  query,
  queryOne,
}));

vi.mock('@/lib/require-auth', () => ({
  requireAuth: (handler: (...args: unknown[]) => Promise<Response>) =>
    async (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) =>
      handler(actorSession, req, ctx),
}));

import { DELETE, GET, PUT } from '@/app/api/users/[id]/route';

describe('GET/DELETE /api/users/[id] authorization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    actorSession.userId = 'user-1';
    actorSession.email = 'admin@example.com';
    actorSession.privilege = 'admin';
    actorSession.sid = 'actor-session-1';
    mapBackendPrivilegeToRole.mockImplementation((privilege: string) => {
      const normalized = privilege.toLowerCase();
      if (normalized === 'super_admin') return 'super_admin';
      if (normalized === 'admin') return 'admin';
      if (normalized === 'inspector') return 'inspector';
      if (normalized === 'general_contractor') return 'general_contractor';
      throw new Error(`Unsupported privilege ${privilege}`);
    });
    canManageTargetRole.mockImplementation((actorRole: string, targetRole: string) => {
      if (actorRole === 'super_admin') {
        return targetRole !== 'super_admin';
      }
      if (actorRole === 'admin') {
        return targetRole === 'inspector' || targetRole === 'general_contractor';
      }
      return false;
    });
  });

  it('allows users to read their own record', async () => {
    actorSession.privilege = 'general_contractor';
    queryOne.mockResolvedValueOnce({
      uuid: 'user-1',
      first_name: 'Taylor',
      last_name: 'Builder',
      privilege: 'general_contractor',
      created_at: '2026-03-01T00:00:00.000Z',
      company_id: companyIdOne,
      sites_assigned: ['site-1'],
      email: 'taylor@example.com',
      disabled_at: null,
    });

    const response = await GET(new NextRequest('http://localhost/api/users/user-1'), {
      params: Promise.resolve({ id: 'user-1' }),
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      data: {
        uuid: 'user-1',
        privilege: 'general_contractor',
      },
    });
  });

  it('forbids non-manager users from reading other users', async () => {
    actorSession.privilege = 'inspector';
    queryOne.mockResolvedValueOnce({
      uuid: 'user-2',
      first_name: 'Morgan',
      last_name: 'Contractor',
      privilege: 'general_contractor',
      created_at: '2026-03-01T00:00:00.000Z',
      company_id: companyIdOne,
      sites_assigned: ['site-1'],
      email: 'morgan@example.com',
      disabled_at: null,
    });

    const response = await GET(new NextRequest('http://localhost/api/users/user-2'), {
      params: Promise.resolve({ id: 'user-2' }),
    });

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: 'Forbidden' });
  });

  it('forbids admins from reading unmanaged admin accounts', async () => {
    actorSession.privilege = 'admin';
    queryOne.mockResolvedValueOnce({
      uuid: 'user-2',
      first_name: 'Another',
      last_name: 'Admin',
      privilege: 'admin',
      created_at: '2026-03-01T00:00:00.000Z',
      company_id: companyIdOne,
      sites_assigned: [],
      email: 'another-admin@example.com',
      disabled_at: null,
    });

    const response = await GET(new NextRequest('http://localhost/api/users/user-2'), {
      params: Promise.resolve({ id: 'user-2' }),
    });

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: 'Forbidden' });
  });

  it('allows super admins to reassign a managed user to a different company and clears site assignments', async () => {
    actorSession.privilege = 'super_admin';
    queryOne
      .mockResolvedValueOnce({
        uuid: 'user-2',
        first_name: 'Casey',
        last_name: 'Admin',
        privilege: 'admin',
        created_at: '2026-03-01T00:00:00.000Z',
        company_id: companyIdOne,
        sites_assigned: ['site-1'],
        email: 'casey-admin@example.com',
        account_status: 'active',
        disabled_at: null,
        pass: 'hashed-password',
      })
      .mockResolvedValueOnce({
        id: companyIdTwo,
      });

    const clientQuery = vi.fn().mockResolvedValueOnce({
      rows: [
        {
          uuid: 'user-2',
          first_name: 'Casey',
          last_name: 'Admin',
          privilege: 'admin',
          created_at: '2026-03-01T00:00:00.000Z',
          company_id: companyIdTwo,
          sites_assigned: [],
          email: 'casey-admin@example.com',
          account_status: 'active',
          disabled_at: null,
        },
      ],
    });

    withAuthSessionTransaction.mockImplementationOnce(
      async (callback: (client: { query: typeof clientQuery }) => Promise<void>) =>
        callback({ query: clientQuery }),
    );

    const response = await PUT(
      new NextRequest('http://localhost/api/users/user-2', {
        method: 'PUT',
        body: JSON.stringify({
          company_id: companyIdTwo,
        }),
        headers: {
          'content-type': 'application/json',
        },
      }),
      {
        params: Promise.resolve({ id: 'user-2' }),
      },
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      data: {
        uuid: 'user-2',
        company_id: companyIdTwo,
        sites_assigned: [],
      },
    });
    expect(clientQuery).toHaveBeenCalledWith(
      expect.stringContaining('company_id = $1'),
      [companyIdTwo, 'user-2'],
    );
  });

  it('accepts seeded PostgreSQL uuid values for company reassignment', async () => {
    actorSession.privilege = 'super_admin';
    queryOne
      .mockResolvedValueOnce({
        uuid: 'user-2',
        first_name: 'Taylor',
        last_name: 'Contractor',
        privilege: 'general_contractor',
        created_at: '2026-03-01T00:00:00.000Z',
        company_id: companyIdTwo,
        sites_assigned: ['site-1'],
        email: 'taylor@example.com',
        account_status: 'active',
        disabled_at: null,
        pass: 'hashed-password',
      })
      .mockResolvedValueOnce({
        id: seededCompanyId,
      });

    const clientQuery = vi.fn().mockResolvedValueOnce({
      rows: [
        {
          uuid: 'user-2',
          first_name: 'Taylor',
          last_name: 'Contractor',
          privilege: 'general_contractor',
          created_at: '2026-03-01T00:00:00.000Z',
          company_id: seededCompanyId,
          sites_assigned: [],
          email: 'taylor@example.com',
          account_status: 'active',
          disabled_at: null,
        },
      ],
    });

    withAuthSessionTransaction.mockImplementationOnce(
      async (callback: (client: { query: typeof clientQuery }) => Promise<void>) =>
        callback({ query: clientQuery }),
    );

    const response = await PUT(
      new NextRequest('http://localhost/api/users/user-2', {
        method: 'PUT',
        body: JSON.stringify({
          company_id: seededCompanyId,
        }),
        headers: {
          'content-type': 'application/json',
        },
      }),
      {
        params: Promise.resolve({ id: 'user-2' }),
      },
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      data: {
        uuid: 'user-2',
        company_id: seededCompanyId,
      },
    });
  });

  it('forbids admins from changing company assignment', async () => {
    actorSession.privilege = 'admin';
    queryOne
      .mockResolvedValueOnce({
        uuid: 'user-2',
        first_name: 'Jordan',
        last_name: 'Inspector',
        privilege: 'inspector',
        created_at: '2026-03-01T00:00:00.000Z',
        company_id: companyIdOne,
        sites_assigned: ['site-1'],
        email: 'jordan-inspector@example.com',
        account_status: 'active',
        disabled_at: null,
        pass: 'hashed-password',
      })
      .mockResolvedValueOnce({
        company_id: companyIdOne,
      });

    const response = await PUT(
      new NextRequest('http://localhost/api/users/user-2', {
        method: 'PUT',
        body: JSON.stringify({
          company_id: companyIdTwo,
        }),
        headers: {
          'content-type': 'application/json',
        },
      }),
      {
        params: Promise.resolve({ id: 'user-2' }),
      },
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: 'Only super admins can change company assignments.',
    });
  });

  it('allows super admins to delete managed admin accounts', async () => {
    actorSession.privilege = 'super_admin';
    queryOne.mockResolvedValueOnce({
      uuid: 'user-2',
      first_name: 'Admin',
      last_name: 'User',
      privilege: 'admin',
      created_at: '2026-03-01T00:00:00.000Z',
      company_id: companyIdTwo,
      sites_assigned: [],
      email: 'admin@example.com',
      disabled_at: null,
    });
    query.mockResolvedValueOnce([{ uuid: 'user-2' }]);

    const response = await DELETE(new NextRequest('http://localhost/api/users/user-2', {
      method: 'DELETE',
    }), {
      params: Promise.resolve({ id: 'user-2' }),
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      data: {
        deleted: true,
        id: 'user-2',
      },
    });
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('forbids admins from deleting peer admin accounts', async () => {
    actorSession.privilege = 'admin';
    queryOne.mockResolvedValueOnce({
      uuid: 'user-2',
      first_name: 'Another',
      last_name: 'Admin',
      privilege: 'admin',
      created_at: '2026-03-01T00:00:00.000Z',
      company_id: companyIdOne,
      sites_assigned: [],
      email: 'another-admin@example.com',
      disabled_at: null,
    });

    const response = await DELETE(new NextRequest('http://localhost/api/users/user-2', {
      method: 'DELETE',
    }), {
      params: Promise.resolve({ id: 'user-2' }),
    });

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: 'Forbidden' });
    expect(query).not.toHaveBeenCalled();
  });

  it('forbids admins from reading users in another company', async () => {
    actorSession.privilege = 'admin';
    queryOne
      .mockResolvedValueOnce({
        uuid: 'user-2',
        first_name: 'Other',
        last_name: 'Company',
        privilege: 'inspector',
        created_at: '2026-03-01T00:00:00.000Z',
        company_id: companyIdTwo,
        sites_assigned: [],
        email: 'other-company@example.com',
        disabled_at: null,
      })
      .mockResolvedValueOnce({
        company_id: companyIdOne,
      });

    const response = await GET(new NextRequest('http://localhost/api/users/user-2'), {
      params: Promise.resolve({ id: 'user-2' }),
    });

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: 'Forbidden' });
  });

  it('forbids self-deletion even for super admins', async () => {
    actorSession.privilege = 'super_admin';

    const response = await DELETE(new NextRequest('http://localhost/api/users/user-1', {
      method: 'DELETE',
    }), {
      params: Promise.resolve({ id: 'user-1' }),
    });

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: 'You cannot delete your own account.',
    });
    expect(queryOne).not.toHaveBeenCalled();
  });
});
