import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const {
  actor,
  buildSitePublicSlug,
  companyIdNine,
  companyIdOne,
  getAuthenticatedActor,
  query,
  requireActorPermission,
  txQuery,
  withDbTransaction,
} = vi.hoisted(() => ({
  companyIdOne: '11111111-1111-4111-8111-111111111111',
  companyIdNine: '99999999-9999-4999-8999-999999999999',
  actor: {
    userId: 'user-1',
    role: 'general_contractor',
    companyId: '11111111-1111-4111-8111-111111111111' as string | null,
    assignedSiteIds: ['site-1'],
  },
  buildSitePublicSlug: vi.fn(),
  getAuthenticatedActor: vi.fn(),
  query: vi.fn(),
  requireActorPermission: vi.fn(),
  txQuery: vi.fn(),
  withDbTransaction: vi.fn(),
}));

vi.mock('@/lib/auth/resource-access', () => ({
  appendAccessibleSiteConstraint: vi.fn((actorValue, _column, conditions, values, index) => {
    if (!actorValue) {
      conditions.push('1 = 0');
      return index;
    }
    return index;
  }),
  getAuthenticatedActor,
  requireActorPermission,
}));

vi.mock('@/lib/db', () => ({
  query,
  withDbTransaction,
}));

vi.mock('@/lib/jobsite-workflow', () => ({
  buildSitePublicSlug,
  getInitialJobsiteLifecycleStatus: vi.fn(() => 'pending'),
  isManagerRole: vi.fn((role: string) => role === 'admin' || role === 'super_admin'),
}));

vi.mock('@/lib/require-auth', () => ({
  requireAuth: (handler: (...args: unknown[]) => Promise<Response>) =>
    async (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) =>
      handler({ userId: actor.userId }, req, ctx),
}));

import { GET, POST } from '@/app/api/sites/route';

describe('/api/sites', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    actor.userId = 'user-1';
    actor.role = 'general_contractor';
    actor.companyId = companyIdOne;
    actor.assignedSiteIds = ['site-1'];
    buildSitePublicSlug.mockReturnValue('pending-site-slug');
    getAuthenticatedActor.mockResolvedValue(actor);
    requireActorPermission.mockReturnValue(null);
    withDbTransaction.mockImplementation(async (callback: (client: { query: typeof txQuery }) => Promise<void>) =>
      callback({ query: txQuery }),
    );
  });

  it('creates contractor jobsites in pending status and persists creator assignment', async () => {
    txQuery
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'site-2',
            company_id: companyIdOne,
            name: 'Pending Site',
            status: 'pending',
            lifecycle_status: 'pending',
            compliance_score: 0,
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] });

    const request = new NextRequest('http://localhost/api/sites', {
      method: 'POST',
      body: JSON.stringify({
        company_id: companyIdOne,
        name: 'Pending Site',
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
    expect(requireActorPermission).toHaveBeenCalledWith(actor, 'create_job_sites');
    expect(body.data.lifecycle_status).toBe('pending');
    expect(body.data.status).toBe('pending');
    expect(txQuery).toHaveBeenCalledTimes(2);
    expect(txQuery.mock.calls[0]?.[1]).toEqual(
      expect.arrayContaining([companyIdOne, 'Pending Site', 'pending', 'pending', 0, 'pending-site-slug']),
    );
    expect(txQuery.mock.calls[1]?.[0]).toContain('ARRAY[]::uuid[]');
    expect(txQuery.mock.calls[1]?.[0]).toContain('$1::uuid');
    expect(txQuery.mock.calls[1]?.[1]).toEqual(['site-2', 'user-1']);
  });

  it('creates admin jobsites in pending status without auto-assigning the creator', async () => {
    actor.role = 'admin';
    actor.companyId = companyIdNine;
    buildSitePublicSlug.mockReturnValue('pending-admin-site-slug');
    txQuery.mockResolvedValueOnce({
        rows: [
          {
            id: 'site-3',
            company_id: companyIdNine,
            name: 'Pending Admin Site',
            status: 'pending',
            lifecycle_status: 'pending',
            compliance_score: 0,
          },
        ],
      });

    const request = new NextRequest('http://localhost/api/sites', {
      method: 'POST',
      body: JSON.stringify({
        company_id: companyIdNine,
        name: 'Pending Admin Site',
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
    expect(body.data.lifecycle_status).toBe('pending');
    expect(body.data.status).toBe('pending');
    expect(txQuery).toHaveBeenCalledTimes(1);
    expect(txQuery.mock.calls[0]?.[1]).toEqual(
      expect.arrayContaining([
        companyIdNine,
        'Pending Admin Site',
        'pending',
        'pending',
        0,
        'pending-admin-site-slug',
      ]),
    );
  });

  it('falls back to the actor company scope when company_id is omitted', async () => {
    txQuery
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'site-4',
            company_id: companyIdOne,
            name: 'Actor Company Site',
            status: 'pending',
            lifecycle_status: 'pending',
            compliance_score: 0,
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] });

    const request = new NextRequest('http://localhost/api/sites', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Actor Company Site',
      }),
      headers: {
        'content-type': 'application/json',
      },
    });

    const response = await POST(request, {
      params: Promise.resolve({}),
    });

    expect(response.status).toBe(201);
    expect(txQuery.mock.calls[0]?.[1]).toEqual(
      expect.arrayContaining([companyIdOne, 'Actor Company Site']),
    );
  });

  it('rejects invalid company ids before hitting the database', async () => {
    actor.role = 'admin';
    actor.companyId = companyIdNine;

    const request = new NextRequest('http://localhost/api/sites', {
      method: 'POST',
      body: JSON.stringify({
        company_id: 'company-1',
        name: 'Invalid Company Site',
      }),
      headers: {
        'content-type': 'application/json',
      },
    });

    const response = await POST(request, {
      params: Promise.resolve({}),
    });
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toBe('company_id must be a valid UUID');
    expect(txQuery).not.toHaveBeenCalled();
  });

  it('requires an explicit company selection for managers without company scope', async () => {
    actor.role = 'super_admin';
    actor.companyId = null;

    const request = new NextRequest('http://localhost/api/sites', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Unscoped Manager Site',
      }),
      headers: {
        'content-type': 'application/json',
      },
    });

    const response = await POST(request, {
      params: Promise.resolve({}),
    });
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toBe('company_id is required');
    expect(txQuery).not.toHaveBeenCalled();
  });

  it('rejects admin attempts to create jobsites for another company', async () => {
    actor.role = 'admin';
    actor.companyId = companyIdNine;

    const request = new NextRequest('http://localhost/api/sites', {
      method: 'POST',
      body: JSON.stringify({
        company_id: companyIdOne,
        name: 'Cross Company Site',
      }),
      headers: {
        'content-type': 'application/json',
      },
    });

    const response = await POST(request, {
      params: Promise.resolve({}),
    });
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.error).toBe('Admins can only create job sites for their own company.');
    expect(txQuery).not.toHaveBeenCalled();
  });

  it('rejects invalid company filters before querying sites', async () => {
    actor.role = 'super_admin';
    actor.companyId = null;

    const response = await GET(
      new NextRequest('http://localhost/api/sites?company_id=company-1'),
      {
        params: Promise.resolve({}),
      },
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toBe('company_id must be a valid UUID');
    expect(query).not.toHaveBeenCalled();
  });

  it('scopes admin site lists to the actor company', async () => {
    actor.role = 'admin';
    actor.companyId = companyIdNine;
    query.mockResolvedValueOnce([]);

    const response = await GET(new NextRequest('http://localhost/api/sites'), {
      params: Promise.resolve({}),
    });

    expect(response.status).toBe(200);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('company_id = $1'),
      [companyIdNine],
    );
  });

  it('rejects admin site list filters outside the actor company', async () => {
    actor.role = 'admin';
    actor.companyId = companyIdNine;

    const response = await GET(
      new NextRequest(`http://localhost/api/sites?company_id=${companyIdOne}`),
      {
        params: Promise.resolve({}),
      },
    );
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.error).toBe('Admins can only view job sites for their own company.');
    expect(query).not.toHaveBeenCalled();
  });
});
