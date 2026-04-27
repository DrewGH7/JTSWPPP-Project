import { NextRequest } from 'next/server';

import {
  getAuthenticatedActor,
  requireActorPermission,
  requireActorSiteAccess,
} from '@/lib/auth/resource-access';
import { notFound, ok, serverError } from '@/lib/api';
import { query, queryOne } from '@/lib/db';
import { requireAuth, type RouteContext } from '@/lib/require-auth';
import type { CameraSnapshot, Site } from '@/lib/types';

export const GET = requireAuth(async (session, req: NextRequest, { params }: RouteContext) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'view_cameras');
    if (permissionError) {
      return permissionError;
    }

    const { id } = await params;
    const site = await queryOne<Pick<Site, 'id'>>('SELECT id FROM sites WHERE id = $1', [id]);
    if (!site) {
      return notFound('Site not found');
    }

    const accessError = requireActorSiteAccess(actor, id);
    if (accessError) {
      return accessError;
    }

    const { searchParams } = new URL(req.url);
    const cameraId = searchParams.get('camera_id')?.trim() || null;
    const reportId = searchParams.get('report_id')?.trim() || null;
    const requestedLimit = Number.parseInt(searchParams.get('limit') ?? '24', 10);
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(Math.max(requestedLimit, 1), 100)
      : 24;

    const conditions = ['site_id = $1', 'deleted_at IS NULL'];
    const values: unknown[] = [id];
    let index = 2;

    if (cameraId) {
      conditions.push(`camera_id = $${index++}`);
      values.push(cameraId);
    }

    if (reportId) {
      conditions.push(`report_id = $${index++}`);
      values.push(reportId);
    }

    values.push(limit);

    const rows = await query<CameraSnapshot>(
      `SELECT *
       FROM camera_snapshots
       WHERE ${conditions.join(' AND ')}
       ORDER BY captured_at DESC
       LIMIT $${index}`,
      values,
    );

    return ok(rows);
  } catch (err) {
    return serverError(err);
  }
});
