import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const {
  actor,
  companyIdOne,
  companyIdTwo,
  getAuthenticatedActor,
  queryOne,
  requireActorSiteAccess,
} = vi.hoisted(() => ({
  companyIdOne: '11111111-1111-4111-8111-111111111111',
  companyIdTwo: '22222222-2222-4222-8222-222222222222',
  actor: {
    userId: 'admin-1',
    role: 'admin',
    companyId: '11111111-1111-4111-8111-111111111111',
    assignedSiteIds: ['site-1'],
  },
  getAuthenticatedActor: vi.fn(),
  queryOne: vi.fn(),
  requireActorSiteAccess: vi.fn(),
}));

vi.mock('@/lib/auth/resource-access', () => ({
  getAuthenticatedActor,
  requireActorPermission: vi.fn(),
  requireActorSiteAccess,
}));

vi.mock('@/lib/db', () => ({
  query: vi.fn(),
  queryOne,
}));

vi.mock('@/lib/jobsite-workflow', () => ({
  isManagerRole: vi.fn((role: string) => role === 'admin' || role === 'super_admin'),
}));

vi.mock('@/lib/require-auth', () => ({
  requireAuth: (handler: (...args: unknown[]) => Promise<Response>) =>
    async (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) =>
      handler({ userId: actor.userId }, req, ctx),
}));

import { PUT } from '@/app/api/sites/[id]/route';

describe('PUT /api/sites/[id]', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    actor.userId = 'admin-1';
    actor.role = 'admin';
    actor.companyId = companyIdOne;
    actor.assignedSiteIds = ['site-1'];
    getAuthenticatedActor.mockResolvedValue(actor);
    requireActorSiteAccess.mockReturnValue(null);
  });

  it('allows managers to archive an accessible jobsite', async () => {
    queryOne
      .mockResolvedValueOnce({
        id: 'site-1',
        company_id: companyIdOne,
        name: 'Managed Site',
        lifecycle_status: 'active',
        status: 'warning',
      })
      .mockResolvedValueOnce({
        id: 'site-1',
        company_id: companyIdOne,
        name: 'Managed Site',
        lifecycle_status: 'archived',
        status: 'warning',
      });

    const request = new NextRequest('http://localhost/api/sites/site-1', {
      method: 'PUT',
      body: JSON.stringify({
        lifecycle_status: 'archived',
      }),
      headers: {
        'content-type': 'application/json',
      },
    });

    const response = await PUT(request, {
      params: Promise.resolve({ id: 'site-1' }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.lifecycle_status).toBe('archived');
    expect(queryOne.mock.calls[1]?.[0]).toContain('lifecycle_status = $1');
    expect(queryOne.mock.calls[1]?.[1]).toEqual(['archived', 'site-1']);
  });

  it('blocks contractors from editing archived jobsites', async () => {
    actor.userId = 'contractor-1';
    actor.role = 'general_contractor';
    actor.assignedSiteIds = ['site-1'];

    queryOne.mockResolvedValueOnce({
      id: 'site-1',
      company_id: companyIdOne,
      name: 'Archived Site',
      lifecycle_status: 'archived',
      status: 'warning',
    });

    const request = new NextRequest('http://localhost/api/sites/site-1', {
      method: 'PUT',
      body: JSON.stringify({
        location: 'Updated location',
      }),
      headers: {
        'content-type': 'application/json',
      },
    });

    const response = await PUT(request, {
      params: Promise.resolve({ id: 'site-1' }),
    });

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: 'Archived jobsites can only be updated by admins.',
    });
    expect(queryOne).toHaveBeenCalledTimes(1);
  });

  it('forbids admins from updating jobsites outside their company', async () => {
    actor.role = 'admin';
    actor.companyId = companyIdOne;

    queryOne.mockResolvedValueOnce({
      id: 'site-2',
      company_id: companyIdTwo,
      name: 'Other Company Site',
      lifecycle_status: 'active',
      status: 'warning',
    });

    const request = new NextRequest('http://localhost/api/sites/site-2', {
      method: 'PUT',
      body: JSON.stringify({
        location: 'Blocked update',
      }),
      headers: {
        'content-type': 'application/json',
      },
    });

    const response = await PUT(request, {
      params: Promise.resolve({ id: 'site-2' }),
    });

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: 'Forbidden' });
    expect(requireActorSiteAccess).not.toHaveBeenCalled();
  });
});
