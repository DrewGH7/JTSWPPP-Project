import { NextResponse } from 'next/server';

import {
  getAuthenticatedActor,
  requireActorPermission,
  requireActorSiteAccess,
} from '@/lib/auth/resource-access';
import { notFound, serverError } from '@/lib/api';
import { queryOne } from '@/lib/db';
import { requireAuth, type RouteContext } from '@/lib/require-auth';
import type { CameraSnapshot } from '@/lib/types';

type SnapshotContentRow = Pick<
  CameraSnapshot,
  'id' | 'site_id' | 'storage_key' | 'storage_bucket' | 'mime_type'
>;

export const GET = requireAuth(async (session, _req, { params }: RouteContext) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'view_cameras');
    if (permissionError) {
      return permissionError;
    }

    const { id } = await params;
    const snapshot = await queryOne<SnapshotContentRow>(
      `SELECT id, site_id, storage_key, storage_bucket, mime_type
       FROM camera_snapshots
       WHERE id = $1
         AND deleted_at IS NULL`,
      [id],
    );

    if (!snapshot) {
      return notFound('Snapshot not found');
    }

    const accessError = requireActorSiteAccess(actor, snapshot.site_id);
    if (accessError) {
      return accessError;
    }

    const workerUrl = process.env.CAMERA_WORKER_URL?.trim();
    if (!workerUrl) {
      return NextResponse.json(
        { error: 'Camera snapshot worker is not configured yet.' },
        { status: 503 },
      );
    }

    const workerToken = process.env.CAMERA_WORKER_TOKEN?.trim();
    const workerRequestUrl = new URL(
      `${workerUrl.replace(/\/$/, '')}/snapshots/object`,
    );
    workerRequestUrl.searchParams.set('key', snapshot.storage_key);
    workerRequestUrl.searchParams.set('bucket', snapshot.storage_bucket);

    const workerResponse = await fetch(workerRequestUrl, {
      headers: {
        ...(workerToken ? { Authorization: `Bearer ${workerToken}` } : {}),
      },
      cache: 'no-store',
    });

    if (!workerResponse.ok) {
      const errorPayload = (await workerResponse
        .json()
        .catch(() => ({}))) as { detail?: string; error?: string };

      return NextResponse.json(
        {
          error:
            errorPayload.error ||
            errorPayload.detail ||
            'Camera snapshot content worker failed to load the object.',
        },
        { status: 502 },
      );
    }

    const contentType =
      workerResponse.headers.get('Content-Type')?.trim() ||
      snapshot.mime_type ||
      'application/octet-stream';
    const payload = await workerResponse.arrayBuffer();

    return new NextResponse(payload, {
      headers: {
        'Cache-Control': 'private, max-age=86400, immutable',
        'Content-Type': contentType,
      },
    });
  } catch (err) {
    return serverError(err);
  }
});
