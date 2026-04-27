import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const {
  actor,
  companyIdOne,
  getAuthenticatedActor,
  query,
} = vi.hoisted(() => ({
  companyIdOne: '11111111-1111-4111-8111-111111111111',
  actor: {
    userId: 'user-1',
    role: 'admin',
    companyId: '11111111-1111-4111-8111-111111111111' as string | null,
    assignedSiteIds: [],
  },
  getAuthenticatedActor: vi.fn(),
  query: vi.fn(),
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
      handler({ userId: actor.userId }, req, ctx),
}));

import { GET, POST } from '@/app/api/companies/route';

describe('GET/POST /api/companies authorization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    actor.userId = 'user-1';
    actor.role = 'admin';
    actor.companyId = companyIdOne;
    getAuthenticatedActor.mockResolvedValue(actor);
  });

  it('returns only the actor company for admins', async () => {
    query.mockResolvedValueOnce([
      {
        id: companyIdOne,
        name: 'Scoped Company',
        created_at: '2026-03-01T00:00:00.000Z',
        updated_at: '2026-03-01T00:00:00.000Z',
      },
    ]);

    const response = await GET(new NextRequest('http://localhost/api/companies'), {
      params: Promise.resolve({}),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toHaveLength(1);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('WHERE id = $1'),
      [companyIdOne],
    );
  });

  it('forbids non-manager roles from listing companies', async () => {
    actor.role = 'inspector';

    const response = await GET(new NextRequest('http://localhost/api/companies'), {
      params: Promise.resolve({}),
    });

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: 'Forbidden' });
    expect(query).not.toHaveBeenCalled();
  });

  it('forbids admins from creating companies', async () => {
    const response = await POST(
      new NextRequest('http://localhost/api/companies', {
        method: 'POST',
        body: JSON.stringify({ name: 'Blocked Company' }),
        headers: {
          'content-type': 'application/json',
        },
      }),
      { params: Promise.resolve({}) },
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: 'Forbidden' });
    expect(query).not.toHaveBeenCalled();
  });

  it('allows super admins to create companies', async () => {
    actor.role = 'super_admin';
    actor.companyId = null;
    query.mockResolvedValueOnce([
      {
        id: '33333333-3333-4333-8333-333333333333',
        name: 'New Company',
        created_at: '2026-03-01T00:00:00.000Z',
        updated_at: '2026-03-01T00:00:00.000Z',
      },
    ]);

    const response = await POST(
      new NextRequest('http://localhost/api/companies', {
        method: 'POST',
        body: JSON.stringify({ name: 'New Company' }),
        headers: {
          'content-type': 'application/json',
        },
      }),
      { params: Promise.resolve({}) },
    );

    expect(response.status).toBe(201);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO companies'),
      ['New Company'],
    );
  });
});
