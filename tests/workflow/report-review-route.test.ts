import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const {
  actor,
  getAuthenticatedActor,
  query,
  queryOne,
  requireActorPermission,
  requireActorSiteAccess,
} = vi.hoisted(() => ({
  actor: {
    userId: 'inspector-1',
    role: 'inspector',
    assignedSiteIds: ['site-1'],
  },
  getAuthenticatedActor: vi.fn(),
  query: vi.fn(),
  queryOne: vi.fn(),
  requireActorPermission: vi.fn(),
  requireActorSiteAccess: vi.fn(),
}));

vi.mock('@/lib/auth/resource-access', () => ({
  appendAccessibleSiteConstraint: vi.fn(
    (_actor: unknown, _columnName: string, _conditions: string[], _values: unknown[], index: number) => index,
  ),
  getAuthenticatedActor,
  requireActorPermission,
  requireActorSiteAccess,
}));

vi.mock('@/lib/db', () => ({
  query,
  queryOne,
}));

vi.mock('@/lib/require-auth', () => ({
  requireAuth: (handler: (...args: unknown[]) => Promise<Response>) =>
    async (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) =>
      handler({ userId: actor.userId }, req, ctx),
}));

import { POST as CREATE_REPORT } from '@/app/api/reports/route';
import { POST as REVIEW_REPORT } from '@/app/api/reports/[id]/review/route';

describe('inspection report workflow routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAuthenticatedActor.mockResolvedValue(actor);
    requireActorPermission.mockReturnValue(null);
    requireActorSiteAccess.mockReturnValue(null);
  });

  it('allows admins to initiate a pending review report when an assigned inspector is provided', async () => {
    actor.userId = 'admin-1';
    actor.role = 'admin';

    queryOne.mockResolvedValueOnce({
      uuid: 'inspector-1',
      privilege: 'inspector',
      sites_assigned: ['site-1'],
      disabled_at: null,
    });
    query.mockResolvedValueOnce([
      {
        id: 'report-1',
        site_id: 'site-1',
        workflow_status: 'pending_review',
        assigned_inspector_user_id: 'inspector-1',
        reviewed_by_user_id: null,
        submitted_at: '2026-03-22T00:00:00.000Z',
      },
    ]);

    const response = await CREATE_REPORT(
      new NextRequest('http://localhost/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          site_id: 'site-1',
          name: 'Weekly Report',
          type: 'weekly',
          format: 'pdf',
          workflow_status: 'pending_review',
          assigned_inspector_user_id: 'inspector-1',
        }),
      }),
      { params: Promise.resolve({}) },
    );

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toMatchObject({
      data: {
        workflow_status: 'pending_review',
        assigned_inspector_user_id: 'inspector-1',
      },
    });
  });

  it('auto-resolves the assigned inspector when a manager initiates a report for a site with one active inspector', async () => {
    actor.userId = 'admin-1';
    actor.role = 'admin';
    query
      .mockResolvedValueOnce([
        {
          uuid: 'inspector-1',
          privilege: 'inspector',
          sites_assigned: ['site-1'],
          account_status: 'active',
          disabled_at: null,
        },
      ])
      .mockResolvedValueOnce([
        {
          id: 'report-2',
          site_id: 'site-1',
          workflow_status: 'pending_review',
          assigned_inspector_user_id: 'inspector-1',
          reviewed_by_user_id: null,
          submitted_at: '2026-03-22T00:00:00.000Z',
        },
      ]);

    const response = await CREATE_REPORT(
      new NextRequest('http://localhost/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          site_id: 'site-1',
          name: 'Weekly Report',
          type: 'weekly',
          format: 'pdf',
          workflow_status: 'pending_review',
        }),
      }),
      { params: Promise.resolve({}) },
    );

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toMatchObject({
      data: {
        workflow_status: 'pending_review',
        assigned_inspector_user_id: 'inspector-1',
      },
    });
  });

  it('rejects manager-initiated reports when multiple active inspectors are assigned to the same site', async () => {
    actor.userId = 'admin-1';
    actor.role = 'admin';
    query.mockResolvedValueOnce([
      {
        uuid: 'inspector-1',
        privilege: 'inspector',
        sites_assigned: ['site-1'],
        account_status: 'active',
        disabled_at: null,
      },
      {
        uuid: 'inspector-2',
        privilege: 'inspector',
        sites_assigned: ['site-1'],
        account_status: 'active',
        disabled_at: null,
      },
    ]);

    const response = await CREATE_REPORT(
      new NextRequest('http://localhost/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          site_id: 'site-1',
          name: 'Weekly Report',
          type: 'weekly',
          format: 'pdf',
          workflow_status: 'pending_review',
        }),
      }),
      { params: Promise.resolve({}) },
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error:
        'Multiple active inspectors are assigned to this jobsite. Keep one assigned inspector before initiating an inspection report.',
    });
  });

  it("prevents inspectors from reviewing another inspector's assigned report", async () => {
    actor.userId = 'inspector-1';
    actor.role = 'inspector';
    queryOne.mockResolvedValueOnce({
      id: 'report-1',
      site_id: 'site-1',
      workflow_status: 'pending_review',
      assigned_inspector_user_id: 'inspector-2',
      reviewed_by_user_id: null,
      metadata: {},
    });

    const response = await REVIEW_REPORT(
      new NextRequest('http://localhost/api/reports/report-1/review', {
        method: 'POST',
        body: JSON.stringify({ action: 'review' }),
      }),
      {
        params: Promise.resolve({ id: 'report-1' }),
      },
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: 'Only the assigned inspector can review this report.',
    });
  });

  it('allows inspectors to review their own assigned pending report', async () => {
    actor.userId = 'inspector-1';
    actor.role = 'inspector';
    queryOne
      .mockResolvedValueOnce({
        id: 'report-3',
        site_id: 'site-1',
        workflow_status: 'pending_review',
        assigned_inspector_user_id: 'inspector-1',
        reviewed_by_user_id: null,
        reviewed_at: null,
        finalized_at: null,
        report_path: null,
        file_size: null,
        metadata: {},
      })
      .mockResolvedValueOnce({
        id: 'report-3',
        site_id: 'site-1',
        workflow_status: 'reviewed',
        assigned_inspector_user_id: 'inspector-1',
        reviewed_by_user_id: 'inspector-1',
        reviewed_at: '2026-03-22T00:00:00.000Z',
        finalized_at: null,
        report_path: null,
        file_size: null,
        metadata: {},
      });

    const response = await REVIEW_REPORT(
      new NextRequest('http://localhost/api/reports/report-3/review', {
        method: 'POST',
        body: JSON.stringify({ action: 'review' }),
      }),
      {
        params: Promise.resolve({ id: 'report-3' }),
      },
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      data: {
        workflow_status: 'reviewed',
        reviewed_by_user_id: 'inspector-1',
      },
    });
  });

  it('finalizes reviewed reports without overwriting the original inspector reviewer', async () => {
    actor.userId = 'admin-1';
    actor.role = 'admin';
    queryOne
      .mockResolvedValueOnce({
        id: 'report-2',
        site_id: 'site-1',
        workflow_status: 'reviewed',
        assigned_inspector_user_id: 'inspector-1',
        reviewed_by_user_id: 'inspector-1',
        reviewed_at: '2026-03-19T00:00:00.000Z',
        finalized_at: null,
        report_path: '/reports/report-2.pdf',
        file_size: '1.2 MB',
        metadata: { stage: 'reviewed' },
      })
      .mockResolvedValueOnce({
        id: 'report-2',
        site_id: 'site-1',
        workflow_status: 'finalized',
        assigned_inspector_user_id: 'inspector-1',
        reviewed_by_user_id: 'inspector-1',
        reviewed_at: '2026-03-19T00:00:00.000Z',
        finalized_at: '2026-03-19T01:00:00.000Z',
        report_path: '/reports/report-2.pdf',
        file_size: '1.2 MB',
        metadata: { stage: 'reviewed' },
      });

    const response = await REVIEW_REPORT(
      new NextRequest('http://localhost/api/reports/report-2/review', {
        method: 'POST',
        body: JSON.stringify({ action: 'finalize' }),
      }),
      {
        params: Promise.resolve({ id: 'report-2' }),
      },
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      data: {
        workflow_status: 'finalized',
        reviewed_by_user_id: 'inspector-1',
      },
    });
  });
});
