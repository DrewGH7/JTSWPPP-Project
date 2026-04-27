import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const {
  actor,
  getAuthenticatedActor,
  query,
  requireActorPermission,
  requireActorSiteAccess,
  syncSiteCameraAssignments,
  transactionQuery,
  withDbTransaction,
} = vi.hoisted(() => ({
  actor: {
    userId: 'super-admin-1',
    role: 'super_admin',
    assignedSiteIds: ['site-1'],
  },
  getAuthenticatedActor: vi.fn(),
  query: vi.fn(),
  requireActorPermission: vi.fn(),
  requireActorSiteAccess: vi.fn(),
  syncSiteCameraAssignments: vi.fn(),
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
  withDbTransaction,
}));

vi.mock('@/lib/site-camera-sync', () => ({
  syncSiteCameraAssignments,
}));

vi.mock('@/lib/require-auth', () => ({
  requireAuth: (handler: (...args: unknown[]) => Promise<Response>) =>
    async (req: NextRequest) => handler({ userId: actor.userId }, req),
}));

import { POST } from '@/app/api/cameras/route';

describe('POST /api/cameras', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAuthenticatedActor.mockResolvedValue(actor);
    requireActorPermission.mockReturnValue(null);
    requireActorSiteAccess.mockReturnValue(null);
    withDbTransaction.mockImplementation(async (callback) =>
      callback({ query: transactionQuery }),
    );
    syncSiteCameraAssignments.mockResolvedValue(undefined);
  });

  it('stores a blank CameraLink placeholder instead of null when no stream URL is provided', async () => {
    transactionQuery.mockResolvedValueOnce({
      rows: [
        {
          id: 'camera-1',
          site_id: 'site-1',
          name: 'North Camera',
          CameraLink: '',
        },
      ],
    });

    const response = await POST(
      new NextRequest('http://localhost/api/cameras', {
        method: 'POST',
        body: JSON.stringify({
          site_id: 'site-1',
          name: 'North Camera',
          location: null,
          status: 'online',
        }),
      })
    );

    expect(requireActorSiteAccess).toHaveBeenCalledWith(actor, 'site-1');
    expect(transactionQuery).toHaveBeenCalledWith(
    expect.stringContaining('"CameraLink"'),
      [
        "site-1",
        "North Camera",
        null,
        "online",
        null,
        null,
        "compliant",
        "",
        "reolink", // provider_type
        null,      // network_host
        null,      // network_port
        null,      // logical_channel
        "cgi",     // snapshot_method
        null,      // stream_protocol
        true,      // supports_snapshot
        false,     // supports_ptz
        null,      // credential_secret_ref
      ]
    );

    expect(syncSiteCameraAssignments).toHaveBeenCalledWith(
      expect.any(Object),
      ['site-1'],
    );
    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toMatchObject({
      data: {
        id: 'camera-1',
        CameraLink: '',
      },
    });
  });
});
