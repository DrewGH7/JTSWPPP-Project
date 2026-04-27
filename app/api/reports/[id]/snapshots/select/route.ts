import { NextRequest } from 'next/server';

import {
  getAuthenticatedActor,
  requireActorPermission,
  requireActorSiteAccess,
} from '@/lib/auth/resource-access';
import { badRequest, notFound, ok, serverError } from '@/lib/api';
import { query, queryOne, withDbTransaction } from '@/lib/db';
import { requireAuth, type RouteContext } from '@/lib/require-auth';
import type { CameraSnapshot, Report } from '@/lib/types';

interface SelectSnapshotsRequestBody {
  snapshot_ids?: string[];
}

export const POST = requireAuth(async (session, req: NextRequest, { params }: RouteContext) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'use_ai_report_generate');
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

    const body = (await req.json().catch(() => ({}))) as SelectSnapshotsRequestBody;
    const snapshotIds = Array.from(
      new Set(
        (body.snapshot_ids ?? [])
          .map((snapshotId) => snapshotId?.toString().trim())
          .filter((snapshotId): snapshotId is string => Boolean(snapshotId)),
      ),
    );

    const previousSelections = await query<{ snapshot_id: string }>(
      `SELECT snapshot_id
       FROM report_snapshot_selections
       WHERE report_id = $1`,
      [id],
    );
    const previousSnapshotIds = previousSelections.map((selection) => selection.snapshot_id);
    const impactedSnapshotIds = Array.from(new Set([...previousSnapshotIds, ...snapshotIds]));

    if (!snapshotIds.length) {
      await withDbTransaction(async (client) => {
        await client.query('DELETE FROM report_snapshot_selections WHERE report_id = $1', [id]);

        if (impactedSnapshotIds.length) {
          await client.query(
            `UPDATE camera_snapshots snapshots
             SET visibility_state = CASE
               WHEN EXISTS (
                 SELECT 1
                 FROM report_snapshot_selections selections
                 WHERE selections.snapshot_id = snapshots.id
               )
                 THEN 'report_selected'
               ELSE 'gallery'
             END
             WHERE snapshots.id = ANY($1::uuid[])`,
            [impactedSnapshotIds],
          );
        }
      });

      return ok([]);
    }

    const snapshots = await query<CameraSnapshot>(
      `SELECT *
       FROM camera_snapshots
       WHERE id = ANY($1::uuid[])
         AND deleted_at IS NULL`,
      [snapshotIds],
    );

    if (snapshots.length !== snapshotIds.length) {
      return badRequest('One or more selected snapshots could not be found.');
    }

    if (snapshots.some((snapshot) => snapshot.site_id !== report.site_id)) {
      return badRequest('Selected snapshots must belong to the same jobsite as the report.');
    }

    const selectionRows = await withDbTransaction(async (client) => {
      await client.query('DELETE FROM report_snapshot_selections WHERE report_id = $1', [id]);

      const insertedSelections: {
        snapshot_id: string;
        selection_order: number;
        selected_at: string;
        selected_by_user_id?: string | null;
      }[] = [];

      for (const [selectionOrder, snapshotId] of snapshotIds.entries()) {
        const insertResult = await client.query<{
          snapshot_id: string;
          selection_order: number;
          selected_at: string;
          selected_by_user_id?: string | null;
        }>(
          `INSERT INTO report_snapshot_selections (
             report_id,
             snapshot_id,
             selected_by_user_id,
             selection_order
           )
           VALUES ($1,$2,$3,$4)
           RETURNING snapshot_id, selection_order, selected_at, selected_by_user_id`,
          [id, snapshotId, actor?.userId ?? session.userId, selectionOrder],
        );

        const insertedSelection = insertResult.rows[0];
        if (insertedSelection) {
          insertedSelections.push(insertedSelection);
        }
      }

      if (impactedSnapshotIds.length) {
        await client.query(
          `UPDATE camera_snapshots snapshots
           SET visibility_state = CASE
             WHEN EXISTS (
               SELECT 1
               FROM report_snapshot_selections selections
               WHERE selections.snapshot_id = snapshots.id
             )
               THEN 'report_selected'
             ELSE 'gallery'
           END
           WHERE snapshots.id = ANY($1::uuid[])`,
          [impactedSnapshotIds],
        );
      }

      return insertedSelections;
    });

    return ok(selectionRows);
  } catch (err) {
    return serverError(err);
  }
});
