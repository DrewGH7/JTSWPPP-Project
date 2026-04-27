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
    userId: 'admin-1',
    role: 'admin',
    assignedSiteIds: ['site-1'],
  },
  getAuthenticatedActor: vi.fn(),
  query: vi.fn(),
  queryOne: vi.fn(),
  requireActorPermission: vi.fn(),
  requireActorSiteAccess: vi.fn(),
}));

vi.mock('@/lib/auth/resource-access', () => ({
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

import { DELETE as UNPUBLISH, POST as PUBLISH } from '@/app/api/reports/[id]/publish/route';
import { GET as GET_PUBLIC_JOBSITE_REPORTS } from '@/app/api/public/jobsites/[slug]/reports/route';
import { GET as GET_PUBLIC_REPORT } from '@/app/api/public/reports/[id]/route';

describe('report publication routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAuthenticatedActor.mockResolvedValue(actor);
    requireActorPermission.mockReturnValue(null);
    requireActorSiteAccess.mockReturnValue(null);
  });

  it('rejects publication for reports that are not finalized', async () => {
    queryOne.mockResolvedValueOnce({
      id: 'report-1',
      site_id: 'site-1',
      workflow_status: 'pending_review',
      finalized_at: null,
      report_path: '/reports/report-1.pdf',
    });

    const response = await PUBLISH(new NextRequest('http://localhost/api/reports/report-1/publish', {
      method: 'POST',
    }), {
      params: Promise.resolve({ id: 'report-1' }),
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: 'Only finalized reports with a report_path can be published.',
    });
  });

  it('publishes and unpublishes finalized reports for public access', async () => {
    queryOne
      .mockResolvedValueOnce({
        id: 'report-2',
        site_id: 'site-1',
        workflow_status: 'finalized',
        finalized_at: '2026-03-18T00:00:00.000Z',
        report_path: '/reports/report-2.pdf',
      })
      .mockResolvedValueOnce({
        id: 'report-2',
        site_id: 'site-1',
        workflow_status: 'finalized',
        finalized_at: '2026-03-18T00:00:00.000Z',
        published_at: '2026-03-19T00:00:00.000Z',
        report_path: '/reports/report-2.pdf',
      })
      .mockResolvedValueOnce({
        id: 'report-2',
        site_id: 'site-1',
        workflow_status: 'finalized',
        finalized_at: '2026-03-18T00:00:00.000Z',
        published_at: '2026-03-19T00:00:00.000Z',
        report_path: '/reports/report-2.pdf',
      })
      .mockResolvedValueOnce({
        id: 'report-2',
        site_id: 'site-1',
        workflow_status: 'finalized',
        finalized_at: '2026-03-18T00:00:00.000Z',
        published_at: null,
        report_path: '/reports/report-2.pdf',
      });

    const publishResponse = await PUBLISH(
      new NextRequest('http://localhost/api/reports/report-2/publish', {
        method: 'POST',
      }),
      {
        params: Promise.resolve({ id: 'report-2' }),
      },
    );
    const unpublishResponse = await UNPUBLISH(
      new NextRequest('http://localhost/api/reports/report-2/publish', {
        method: 'DELETE',
      }),
      {
        params: Promise.resolve({ id: 'report-2' }),
      },
    );

    expect(publishResponse.status).toBe(200);
    await expect(publishResponse.json()).resolves.toMatchObject({
      data: {
        published_at: '2026-03-19T00:00:00.000Z',
      },
    });

    expect(unpublishResponse.status).toBe(200);
    await expect(unpublishResponse.json()).resolves.toMatchObject({
      data: {
        published_at: null,
      },
    });
  });

  it('returns public jobsite listings with only published finalized reports', async () => {
    queryOne.mockResolvedValueOnce({
      id: 'site-1',
      name: 'Public Jobsite',
      public_slug: 'public-jobsite',
    });
    query.mockResolvedValueOnce([
      {
        id: 'report-1',
        name: 'Weekly Report 1',
        type: 'weekly',
        format: 'pdf',
        file_size: '1.2 MB',
        generated_at: '2026-03-18T00:00:00.000Z',
        submitted_at: '2026-03-17T00:00:00.000Z',
        finalized_at: '2026-03-18T00:00:00.000Z',
        published_at: '2026-03-19T00:00:00.000Z',
        report_path: '/reports/report-1.pdf',
      },
    ]);

    const response = await GET_PUBLIC_JOBSITE_REPORTS(
      new NextRequest('http://localhost/api/public/jobsites/public-jobsite/reports'),
      {
        params: Promise.resolve({ slug: 'public-jobsite' }),
      },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.jobsite.title).toBe('Public Jobsite');
    expect(body.data.reports).toHaveLength(1);
    expect(body.data.reports[0].fileUrl).toBe('/reports/report-1.pdf');
  });

  it('returns a pending notice for non-finalized public report lookups', async () => {
    queryOne.mockResolvedValueOnce({
      id: 'report-3',
      name: 'Weekly Report 3',
      site_id: 'site-1',
      site_name: 'Public Jobsite',
      generated_at: '2026-03-19T00:00:00.000Z',
      submitted_at: '2026-03-19T00:00:00.000Z',
      finalized_at: null,
      published_at: null,
      workflow_status: 'pending_review',
      report_path: null,
    });

    const response = await GET_PUBLIC_REPORT(
      new NextRequest('http://localhost/api/public/reports/report-3'),
      {
        params: Promise.resolve({ id: 'report-3' }),
      },
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      data: {
        jobsiteTitle: 'Public Jobsite',
        submittedAt: '2026-03-19T00:00:00.000Z',
        statusLabel: 'Inspection report pending',
        reportAvailable: false,
      },
    });
  });
});
