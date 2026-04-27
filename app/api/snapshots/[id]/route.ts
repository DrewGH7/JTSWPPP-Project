import { NextRequest } from 'next/server';

import {
  getAuthenticatedActor,
  requireActorPermission,
  requireActorSiteAccess,
} from '@/lib/auth/resource-access';
import { badRequest, notFound, ok, serverError, validateEnum } from '@/lib/api';
import { SNAPSHOT_VISIBILITY_STATES } from '@/lib/camera-snapshot-curation';
import { queryOne, withDbTransaction } from '@/lib/db';
import { requireAuth, type RouteContext } from '@/lib/require-auth';
import type { CameraSnapshot, CameraSnapshotVisibilityState } from '@/lib/types';

interface UpdateSnapshotRequestBody {
  visibility_state?: CameraSnapshotVisibilityState;
  release_draft_bindings?: boolean;
}

interface SnapshotRow extends CameraSnapshot {
  active_report_selection_count: string | number;
  draft_report_selection_count: string | number;
  archived_report_selection_count: string | number;
}

async function loadSnapshotRow(id: string) {
  return queryOne<SnapshotRow>(
    `SELECT
       snapshots.*,
       COUNT(selections.id) AS active_report_selection_count,
       COUNT(selections.id) FILTER (
         WHERE reports.published_at IS NULL
           AND reports.workflow_status IS DISTINCT FROM 'finalized'
       ) AS draft_report_selection_count,
       COUNT(selections.id) FILTER (
         WHERE reports.workflow_status = 'finalized'
           OR reports.published_at IS NOT NULL
       ) AS archived_report_selection_count
     FROM camera_snapshots snapshots
     LEFT JOIN report_snapshot_selections selections
       ON selections.snapshot_id = snapshots.id
     LEFT JOIN reports
       ON reports.id = selections.report_id
     WHERE snapshots.id = $1
       AND snapshots.deleted_at IS NULL
     GROUP BY snapshots.id`,
    [id],
  );
}

async function deleteSnapshotObjectFromWorker(snapshot: Pick<CameraSnapshot, 'storage_key' | 'storage_bucket'>) {
  const workerUrl = process.env.CAMERA_WORKER_URL?.trim();
  if (!workerUrl) {
    return 'Camera snapshot worker is not configured yet.';
  }

  const workerToken = process.env.CAMERA_WORKER_TOKEN?.trim();
  const workerRequestUrl = new URL(`${workerUrl.replace(/\/$/, '')}/snapshots/object`);
  workerRequestUrl.searchParams.set('key', snapshot.storage_key);
  workerRequestUrl.searchParams.set('bucket', snapshot.storage_bucket);

  const workerResponse = await fetch(workerRequestUrl, {
    method: 'DELETE',
    headers: {
      ...(workerToken ? { Authorization: `Bearer ${workerToken}` } : {}),
    },
    cache: 'no-store',
  });

  if (workerResponse.ok) {
    return null;
  }

  const errorPayload = (await workerResponse.json().catch(() => ({}))) as {
    detail?: string;
    error?: string;
  };

  return (
    errorPayload.error ||
    errorPayload.detail ||
    workerResponse.statusText ||
    'Camera snapshot worker failed to delete the stored object.'
  );
}

export const PATCH = requireAuth(async (session, req: NextRequest, { params }: RouteContext) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'manage_cameras');
    if (permissionError) {
      return permissionError;
    }

    const body = (await req.json().catch(() => ({}))) as UpdateSnapshotRequestBody;
    const isDraftReleaseAction = body.release_draft_bindings === true;

    if (isDraftReleaseAction && body.visibility_state) {
      return badRequest('Choose either a visibility change or a draft-release action, not both.');
    }

    if (!isDraftReleaseAction && body.visibility_state === undefined) {
      return badRequest('Provide either visibility_state or release_draft_bindings.');
    }

    let visibilityStateResult: CameraSnapshotVisibilityState | null = null;
    if (!isDraftReleaseAction) {
      const validatedVisibilityState = validateEnum(
        body.visibility_state,
        SNAPSHOT_VISIBILITY_STATES,
        'visibility_state',
      );
      if (validatedVisibilityState instanceof Response) {
        return validatedVisibilityState;
      }

      if (validatedVisibilityState === 'report_selected') {
        return badRequest('Snapshots can only become report-selected through report snapshot selection.');
      }

      visibilityStateResult = validatedVisibilityState;
    }

    const { id } = await params;
    const snapshot = await loadSnapshotRow(id);
    if (!snapshot) {
      return notFound('Snapshot not found');
    }

    const siteAccessError = requireActorSiteAccess(actor, snapshot.site_id);
    if (siteAccessError) {
      return siteAccessError;
    }

    const draftReportSelectionCount = Number(snapshot.draft_report_selection_count ?? 0);
    const archivedReportSelectionCount = Number(snapshot.archived_report_selection_count ?? 0);

    if (isDraftReleaseAction) {
      if (draftReportSelectionCount <= 0) {
        return ok(snapshot);
      }

      const updatedSnapshot = await withDbTransaction(async (client) => {
        await client.query(
          `DELETE FROM report_snapshot_selections selections
           USING reports
           WHERE selections.report_id = reports.id
             AND selections.snapshot_id = $1
             AND reports.published_at IS NULL
             AND reports.workflow_status IS DISTINCT FROM 'finalized'`,
          [id],
        );

        const updateResult = await client.query<CameraSnapshot>(
          `UPDATE camera_snapshots snapshots
           SET visibility_state = CASE
             WHEN EXISTS (
               SELECT 1
               FROM report_snapshot_selections selections
               INNER JOIN reports
                 ON reports.id = selections.report_id
               WHERE selections.snapshot_id = snapshots.id
                 AND (reports.workflow_status = 'finalized' OR reports.published_at IS NOT NULL)
             )
               THEN 'report_selected'
             ELSE 'gallery'
           END
           WHERE snapshots.id = $1
           RETURNING *`,
          [id],
        );

        return updateResult.rows[0] ?? null;
      });

      if (!updatedSnapshot) {
        return serverError(new Error('Snapshot draft release returned no row.'));
      }

      return ok(updatedSnapshot);
    }

    if (
      (draftReportSelectionCount > 0 || archivedReportSelectionCount > 0) &&
      snapshot.visibility_state === 'report_selected'
    ) {
      return badRequest(
        'Report-selected snapshots cannot be changed from the media workspace while they are attached to a report.',
      );
    }

    if (!visibilityStateResult) {
      return badRequest('Provide a valid visibility_state.');
    }

    if (snapshot.visibility_state === visibilityStateResult) {
      return ok(snapshot);
    }

    const updatedSnapshot = await queryOne<CameraSnapshot>(
      `UPDATE camera_snapshots
       SET visibility_state = $1
       WHERE id = $2
       RETURNING *`,
      [visibilityStateResult, id],
    );

    if (!updatedSnapshot) {
      return serverError(new Error('Snapshot update returned no row.'));
    }

    return ok(updatedSnapshot);
  } catch (err) {
    return serverError(err);
  }
});

export const DELETE = requireAuth(async (session, _req: NextRequest, { params }: RouteContext) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'manage_cameras');
    if (permissionError) {
      return permissionError;
    }

    const { id } = await params;
    const snapshot = await loadSnapshotRow(id);
    if (!snapshot) {
      return notFound('Snapshot not found');
    }

    const siteAccessError = requireActorSiteAccess(actor, snapshot.site_id);
    if (siteAccessError) {
      return siteAccessError;
    }

    if (snapshot.visibility_state !== 'transient') {
      return badRequest('Only review-queue captures can be deleted.');
    }

    const activeReportSelectionCount = Number(snapshot.active_report_selection_count ?? 0);
    if (activeReportSelectionCount > 0) {
      return badRequest('Report-bound snapshots cannot be deleted from the media workspace.');
    }

    const softDeletedSnapshot = await queryOne<CameraSnapshot>(
      `UPDATE camera_snapshots
       SET deleted_at = now(),
           deleted_by_user_id = $1,
           storage_delete_status = 'pending_cleanup',
           storage_deleted_at = NULL,
           storage_delete_error = NULL
       WHERE id = $2
         AND deleted_at IS NULL
       RETURNING *`,
      [actor?.userId ?? session.userId, id],
    );

    if (!softDeletedSnapshot) {
      return notFound('Snapshot not found');
    }

    const workerDeleteError = await deleteSnapshotObjectFromWorker(softDeletedSnapshot);
    const finalizedSnapshot = workerDeleteError
      ? await queryOne<CameraSnapshot>(
          `UPDATE camera_snapshots
           SET storage_delete_status = 'pending_cleanup',
               storage_delete_error = $1
           WHERE id = $2
           RETURNING *`,
          [workerDeleteError, id],
        )
      : await queryOne<CameraSnapshot>(
          `UPDATE camera_snapshots
           SET storage_delete_status = 'deleted',
               storage_deleted_at = now(),
               storage_delete_error = NULL
           WHERE id = $1
           RETURNING *`,
          [id],
        );

    if (!finalizedSnapshot) {
      return serverError(new Error('Snapshot delete returned no row.'));
    }

    return ok(finalizedSnapshot);
  } catch (err) {
    return serverError(err);
  }
});
