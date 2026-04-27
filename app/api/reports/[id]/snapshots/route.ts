import { NextRequest } from 'next/server';

import {
  getAuthenticatedActor,
  requireActorPermission,
  requireActorSiteAccess,
} from '@/lib/auth/resource-access';
import { notFound, ok, serverError } from '@/lib/api';
import { query, queryOne } from '@/lib/db';
import { requireAuth, type RouteContext } from '@/lib/require-auth';
import type { CameraSnapshot, Report } from '@/lib/types';

interface ReportSelectedSnapshotRow extends CameraSnapshot {
  camera_name?: string | null;
  selection_order: number;
  selected_at: string;
  selected_by_user_id?: string | null;
}

export const GET = requireAuth(async (session, _req: NextRequest, { params }: RouteContext) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'view_reports');
    if (permissionError) {
      return permissionError;
    }

    const { id } = await params;
    const report = await queryOne<Pick<Report, 'id' | 'site_id'>>(
      'SELECT id, site_id FROM reports WHERE id = $1',
      [id],
    );
    if (!report) {
      return notFound('Report not found');
    }

    const accessError = requireActorSiteAccess(actor, report.site_id);
    if (accessError) {
      return accessError;
    }

    const rows = await query<ReportSelectedSnapshotRow>(
      `SELECT
         snapshots.*,
         cameras.name AS camera_name,
         selections.selection_order,
         selections.selected_at,
         selections.selected_by_user_id
       FROM report_snapshot_selections selections
       INNER JOIN camera_snapshots snapshots
         ON snapshots.id = selections.snapshot_id
       INNER JOIN cameras
         ON cameras.id = snapshots.camera_id
       WHERE selections.report_id = $1
         AND snapshots.deleted_at IS NULL
       ORDER BY selections.selection_order ASC, selections.selected_at ASC`,
      [id],
    );

    return ok(rows);
  } catch (err) {
    return serverError(err);
  }
});
