import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const {
  actor,
  actorSession,
  bcryptHash,
  canManageTargetRole,
  companyIdOne,
  companyIdTwo,
  getAuthenticatedActor,
  mapBackendPrivilegeToRole,
  query,
} = vi.hoisted(() => ({
  actor: {
    userId: 'user-1',
    role: 'admin',
    companyId: '11111111-1111-4111-8111-111111111111' as string | null,
    assignedSiteIds: [],
  },
  actorSession: {
    userId: 'user-1',
    email: 'admin@example.com',
    privilege: 'admin',
    sid: 'actor-session-1',
  },
  companyIdOne: '11111111-1111-4111-8111-111111111111',
  companyIdTwo: '22222222-2222-4222-8222-222222222222',
  bcryptHash: vi.fn(),
  canManageTargetRole: vi.fn(),
  getAuthenticatedActor: vi.fn(),
  mapBackendPrivilegeToRole: vi.fn(),
  query: vi.fn(),
}));

vi.mock('bcryptjs', () => ({
  default: {
    hash: bcryptHash,
  },
}));

vi.mock('@/lib/auth/access', () => ({
  canManageTargetRole,
}));

vi.mock('@/lib/auth/backend-session', () => ({
  mapBackendPrivilegeToRole,
}));

vi.mock('@/lib/auth/resource-access', () => ({
  getAuthenticatedActor,
}));

vi.mock('@/lib/db', () => ({
  query,
}));

vi.mock('@/lib/require-auth', () => ({
  requireAuth: (handler: (...args: unknown[]) => Promise<Response>) =>
    async (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) =>
      handler(actorSession, req, ctx),
}));

import { GET, POST } from '@/app/api/users/route';

describe('GET/POST /api/users authorization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    actor.userId = 'user-1';
    actor.role = 'admin';
    actor.companyId = companyIdOne;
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
    canManageTargetRole.mockReturnValue(true);
    getAuthenticatedActor.mockResolvedValue(actor);
  });

  it('forbids non-manager roles from listing users', async () => {
    actor.role = 'inspector';
    actorSession.privilege = 'inspector';

    const response = await GET(new NextRequest('http://localhost/api/users'), {
      params: Promise.resolve({}),
    });

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: 'Forbidden',
    });
    expect(query).not.toHaveBeenCalled();
  });

  it('allows admins to list users', async () => {
    query.mockResolvedValueOnce([
      {
        uuid: 'user-1',
        first_name: 'Admin',
        last_name: 'User',
        privilege: 'admin',
        created_at: '2026-03-01T00:00:00.000Z',
        company_id: companyIdOne,
        sites_assigned: [],
        email: 'admin@example.com',
        disabled_at: null,
      },
    ]);

    const response = await GET(new NextRequest('http://localhost/api/users'), {
      params: Promise.resolve({}),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toHaveLength(1);
    expect(query).toHaveBeenCalledTimes(1);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('WHERE company_id = $1'),
      [companyIdOne],
    );
  });

  it('forbids admins from creating roles they do not manage', async () => {
    actorSession.privilege = 'admin';
    canManageTargetRole.mockReturnValueOnce(false);

    const request = new NextRequest('http://localhost/api/users', {
      method: 'POST',
      body: JSON.stringify({
        first_name: 'New',
        last_name: 'Admin',
        email: 'new-admin@example.com',
        pass: 'Password123!',
        privilege: 'admin',
      }),
      headers: {
        'content-type': 'application/json',
      },
    });

    const response = await POST(request, {
      params: Promise.resolve({}),
    });

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: 'Forbidden',
    });
    expect(query).not.toHaveBeenCalled();
  });

  it('allows super admins to create managed roles using canonical privilege keys', async () => {
    actor.role = 'super_admin';
    actor.companyId = null;
    actorSession.privilege = 'super_admin';
    canManageTargetRole.mockReturnValueOnce(true);
    bcryptHash.mockResolvedValueOnce('hashed-password');
    query.mockResolvedValueOnce([
      {
        uuid: 'user-2',
        first_name: 'New',
        last_name: 'Admin',
        privilege: 'admin',
        created_at: '2026-03-01T00:00:00.000Z',
        company_id: companyIdTwo,
        sites_assigned: [],
        email: 'new-admin@example.com',
        disabled_at: null,
      },
    ]);

    const request = new NextRequest('http://localhost/api/users', {
      method: 'POST',
      body: JSON.stringify({
        first_name: 'New',
        last_name: 'Admin',
        email: 'new-admin@example.com',
        pass: 'Password123!',
        privilege: 'Admin',
        company_id: companyIdTwo,
      }),
      headers: {
        'content-type': 'application/json',
      },
    });

    const response = await POST(request, {
      params: Promise.resolve({}),
    });
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.data.privilege).toBe('admin');
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO "Users"'),
      expect.arrayContaining(['admin', companyIdTwo]),
    );
  });

  it('rejects invalid company ids during user creation before insert', async () => {
    actor.role = 'super_admin';
    actor.companyId = null;
    actorSession.privilege = 'super_admin';
    canManageTargetRole.mockReturnValueOnce(true);

    const request = new NextRequest('http://localhost/api/users', {
      method: 'POST',
      body: JSON.stringify({
        first_name: 'Bad',
        last_name: 'Company',
        email: 'bad-company@example.com',
        pass: 'Password123!',
        privilege: 'inspector',
        company_id: 'company-1',
      }),
      headers: {
        'content-type': 'application/json',
      },
    });

    const response = await POST(request, {
      params: Promise.resolve({}),
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: 'company_id must be a valid UUID',
    });
    expect(query).not.toHaveBeenCalled();
  });

  it('rejects admin attempts to create users outside their company scope', async () => {
    actorSession.privilege = 'admin';
    canManageTargetRole.mockReturnValueOnce(true);

    const request = new NextRequest('http://localhost/api/users', {
      method: 'POST',
      body: JSON.stringify({
        first_name: 'Cross',
        last_name: 'Company',
        email: 'cross-company@example.com',
        pass: 'Password123!',
        privilege: 'inspector',
        company_id: companyIdTwo,
      }),
      headers: {
        'content-type': 'application/json',
      },
    });

    const response = await POST(request, {
      params: Promise.resolve({}),
    });

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: 'Admins can only create users for their own company.',
    });
    expect(query).not.toHaveBeenCalled();
  });
});
