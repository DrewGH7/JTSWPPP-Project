import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const {
  actor,
  getAuthenticatedActor,
  queryOne,
  requireActorPermission,
  requireActorSiteAccess,
  transactionQuery,
  withDbTransaction,
} = vi.hoisted(() => ({
  actor: {
    userId: 'admin-1',
    role: 'admin',
    assignedSiteIds: ['site-1', 'site-2'],
  },
  getAuthenticatedActor: vi.fn(),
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
  queryOne,
  withDbTransaction,
}));

vi.mock('@/lib/require-auth', () => ({
  requireAuth: (handler: (...args: unknown[]) => Promise<Response>) =>
    async (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) =>
      handler({ userId: actor.userId }, req, ctx),
}));

import { PUT } from '@/app/api/cameras/[id]/route';

describe('camera reassignment route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAuthenticatedActor.mockResolvedValue(actor);
    requireActorPermission.mockReturnValue(null);
    requireActorSiteAccess.mockReturnValue(null);
    withDbTransaction.mockImplementation(async (callback) =>
      callback({ query: transactionQuery }),
    );
  });

  it('reassigns cameras to another accessible jobsite', async () => {
    queryOne.mockResolvedValueOnce({
      id: 'camera-1',
      site_id: 'site-1',
      name: 'North Camera',
    });
    transactionQuery
      .mockResolvedValueOnce({
        id: 'camera-1',
        rows: [
          {
            id: 'camera-1',
            site_id: 'site-2',
            name: 'North Camera',
          },
        ],
      });
    transactionQuery.mockResolvedValueOnce({ rows: [] });

    const response = await PUT(
      new NextRequest('http://localhost/api/cameras/camera-1', {
        method: 'PUT',
        body: JSON.stringify({ site_id: 'site-2' }),
      }),
      {
        params: Promise.resolve({ id: 'camera-1' }),
      },
    );

    expect(requireActorSiteAccess).toHaveBeenNthCalledWith(1, actor, 'site-1');
    expect(requireActorSiteAccess).toHaveBeenNthCalledWith(2, actor, 'site-2');
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      data: {
        site_id: 'site-2',
      },
    });
  });

  it('rejects blank target jobsite values', async () => {
    queryOne.mockResolvedValueOnce({
      id: 'camera-1',
      site_id: 'site-1',
      name: 'North Camera',
    });

    const response = await PUT(
      new NextRequest('http://localhost/api/cameras/camera-1', {
        method: 'PUT',
        body: JSON.stringify({ site_id: '   ' }),
      }),
      {
        params: Promise.resolve({ id: 'camera-1' }),
      },
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: 'site_id is required',
    });
  });
});
