import { NextRequest } from 'next/server';

import {
  appendAccessibleSiteConstraint,
  getAuthenticatedActor,
  requireActorPermission,
} from '@/lib/auth/resource-access';
import { badRequest, ok, serverError } from '@/lib/api';
import { query } from '@/lib/db';
import { requireAuth } from '@/lib/require-auth';
import { isUuid } from '@/lib/validation/uuid';
import type { SiteLatestSnapshotPreview } from '@/lib/types';

interface LatestSnapshotPreviewRow {
  site_id: string;
  snapshot_id: string;
  camera_id: string;
  camera_name?: string | null;
  captured_at: string;
}

export const GET = requireAuth(async (session, req: NextRequest) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'view_assigned_job_sites');
    if (permissionError) {
      return permissionError;
    }

    const { searchParams } = new URL(req.url);
    const requestedSiteIds = (searchParams.get('site_ids') ?? '')
      .split(',')
      .map((siteId) => siteId.trim())
      .filter(Boolean);

    if (requestedSiteIds.some((siteId) => !isUuid(siteId))) {
      return badRequest('site_ids must be a comma-separated list of valid UUIDs.');
    }

    const conditions = [`snapshots.capture_status = 'captured'`, `snapshots.deleted_at IS NULL`];
    const values: unknown[] = [];
    let index = 1;

    if (requestedSiteIds.length) {
      conditions.push(`snapshots.site_id = ANY($${index})`);
      values.push(requestedSiteIds);
      index += 1;
    }

    index = appendAccessibleSiteConstraint(actor, 'snapshots.site_id', conditions, values, index);

    const rows = await query<LatestSnapshotPreviewRow>(
      `SELECT DISTINCT ON (snapshots.site_id)
         snapshots.site_id,
         snapshots.id AS snapshot_id,
         snapshots.camera_id,
         cameras.name AS camera_name,
         snapshots.captured_at
       FROM camera_snapshots snapshots
       INNER JOIN cameras
         ON cameras.id = snapshots.camera_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY snapshots.site_id ASC, snapshots.captured_at DESC`,
      values,
    );

    const payload: SiteLatestSnapshotPreview[] = rows.map((row) => ({
      site_id: row.site_id,
      snapshot_id: row.snapshot_id,
      camera_id: row.camera_id,
      camera_name: row.camera_name ?? null,
      captured_at: row.captured_at,
      preview_url: `/api/snapshots/${row.snapshot_id}/content`,
    }));

    return ok(payload);
  } catch (err) {
    return serverError(err);
  }
});
