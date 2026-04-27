import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const {
  actor,
  companyIdOne,
  getAuthenticatedActor,
  query,
  queryOne,
  requireActorPermission,
  requireActorSiteAccess,
  transactionQuery,
  withDbTransaction,
} = vi.hoisted(() => ({
  companyIdOne: '11111111-1111-4111-8111-111111111111',
  actor: {
    userId: 'admin-1',
    role: 'admin',
    companyId: '11111111-1111-4111-8111-111111111111',
    assignedSiteIds: ['site-1'],
  },
  getAuthenticatedActor: vi.fn(),
  query: vi.fn(),
  queryOne: vi.fn(),
  requireActorPermission: vi.fn(),
  requireActorSiteAccess: vi.fn(),
  transactionQuery: vi.fn(),
  withDbTransaction: vi.fn(),
}));

vi.mock('@/lib/auth/resource-access', () => ({
  getAuthenticatedActor,
  requireActorPermission,
  requireActorSiteAccess,
}));

vi.mock('@/lib/db', () => ({
  query,
  queryOne,
  withDbTransaction,
}));

vi.mock('@/lib/require-auth', () => ({
  requireAuth: (handler: (...args: unknown[]) => Promise<Response>) =>
    async (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) =>
      handler({ userId: actor.userId }, req, ctx),
}));

import { POST } from '@/app/api/sites/[id]/approve/route';

describe('POST /api/sites/[id]/approve', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    actor.companyId = '11111111-1111-4111-8111-111111111111';
    getAuthenticatedActor.mockResolvedValue(actor);
    requireActorPermission.mockReturnValue(null);
    requireActorSiteAccess.mockReturnValue(null);
    withDbTransaction.mockImplementation(async (callback) =>
      callback({ query: transactionQuery }),
    );
  });

  it('approves pending jobsites into active status and clears review flags', async () => {
    const approvedSite = {
      id: 'site-1',
      name: 'Pending Site',
      lifecycle_status: 'active',
      needs_review: false,
      status: 'warning',
    };
    const selectedUser = {
      uuid: 'user-1',
      privilege: 'inspector',
      company_id: companyIdOne,
      sites_assigned: [],
      account_status: 'active',
      disabled_at: null,
    };

    queryOne
      .mockResolvedValueOnce({
        id: 'site-1',
        name: 'Pending Site',
        company_id: companyIdOne,
        lifecycle_status: 'pending',
        needs_review: true,
        status: 'pending',
      });
    query
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([selectedUser])
      .mockResolvedValueOnce([{ id: 'camera-1', site_id: 'site-2' }]);
    transactionQuery
      .mockResolvedValueOnce({ rows: [approvedSite] })
      .mockResolvedValueOnce({ rows: [selectedUser] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [approvedSite] });

    const response = await POST(new NextRequest('http://localhost/api/sites/site-1/approve', {
      method: 'POST',
      body: JSON.stringify({
        location: '123 Demo Way',
        project_manager: 'Taylor Admin',
        assigned_user_ids: ['user-1'],
        attach_camera_ids: ['camera-1'],
      }),
    }), {
      params: Promise.resolve({ id: 'site-1' }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(requireActorPermission).toHaveBeenCalledWith(actor, 'approve_pending_job_sites');
    expect(body.data.lifecycle_status).toBe('active');
    expect(body.data.needs_review).toBe(false);
  });

  it('rejects approval attempts for archived jobsites', async () => {
    queryOne.mockResolvedValueOnce({
      id: 'site-1',
      name: 'Archived Site',
      company_id: companyIdOne,
      lifecycle_status: 'archived',
      needs_review: false,
    });

    const response = await POST(new NextRequest('http://localhost/api/sites/site-1/approve', {
      method: 'POST',
    }), {
      params: Promise.resolve({ id: 'site-1' }),
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: 'Archived jobsites cannot be approved.',
    });
  });
});
