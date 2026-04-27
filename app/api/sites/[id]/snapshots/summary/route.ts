import { NextRequest } from 'next/server';

import {
  getAuthenticatedActor,
  requireActorPermission,
  requireActorSiteAccess,
} from '@/lib/auth/resource-access';
import { notFound, ok, serverError } from '@/lib/api';
import { query, queryOne } from '@/lib/db';
import { requireAuth, type RouteContext } from '@/lib/require-auth';
import type {
  CameraSnapshotPreview,
  SnapshotReportBindingPreview,
  SnapshotReportUsageState,
  Site,
  SiteSnapshotSummary,
} from '@/lib/types';

interface SnapshotSummaryRow
  extends Omit<
    CameraSnapshotPreview,
    'preview_url' | 'report_usage_state' | 'draft_report_bindings' | 'archived_report_bindings'
  > {
  draft_report_bindings?: SnapshotReportBindingPreview[] | null;
  archived_report_bindings?: SnapshotReportBindingPreview[] | null;
  report_usage_state?: SnapshotReportUsageState | null;
}

function addPreviewUrl(snapshot: SnapshotSummaryRow): CameraSnapshotPreview {
  return {
    ...snapshot,
    report_usage_state: snapshot.report_usage_state ?? 'unbound',
    draft_report_bindings: snapshot.draft_report_bindings ?? [],
    archived_report_bindings: snapshot.archived_report_bindings ?? [],
    preview_url: `/api/snapshots/${snapshot.id}/content`,
  };
}

const SNAPSHOT_REPORT_USAGE_SELECT = `
  COALESCE(draft_report_bindings.bindings, '[]'::jsonb) AS draft_report_bindings,
  COALESCE(archived_report_bindings.bindings, '[]'::jsonb) AS archived_report_bindings,
  CASE
    WHEN jsonb_array_length(COALESCE(archived_report_bindings.bindings, '[]'::jsonb)) > 0
      THEN 'archived_evidence'
    WHEN jsonb_array_length(COALESCE(draft_report_bindings.bindings, '[]'::jsonb)) > 0
      THEN 'draft_attached'
    ELSE 'unbound'
  END AS report_usage_state
`;

const SNAPSHOT_REPORT_USAGE_JOINS = `
  LEFT JOIN LATERAL (
    SELECT
      jsonb_agg(
        jsonb_build_object(
          'report_id', reports.id,
          'report_name', reports.name,
          'workflow_status', reports.workflow_status,
          'finalized_at', reports.finalized_at,
          'published_at', reports.published_at
        )
        ORDER BY COALESCE(reports.generated_at, reports.created_at) DESC
      ) AS bindings
    FROM report_snapshot_selections selections
    INNER JOIN reports
      ON reports.id = selections.report_id
    WHERE selections.snapshot_id = snapshots.id
      AND reports.published_at IS NULL
      AND reports.workflow_status IS DISTINCT FROM 'finalized'
  ) draft_report_bindings ON TRUE
  LEFT JOIN LATERAL (
    SELECT
      jsonb_agg(
        jsonb_build_object(
          'report_id', reports.id,
          'report_name', reports.name,
          'workflow_status', reports.workflow_status,
          'finalized_at', reports.finalized_at,
          'published_at', reports.published_at
        )
        ORDER BY COALESCE(reports.finalized_at, reports.published_at, reports.generated_at, reports.created_at) DESC
      ) AS bindings
    FROM report_snapshot_selections selections
    INNER JOIN reports
      ON reports.id = selections.report_id
    WHERE selections.snapshot_id = snapshots.id
      AND (reports.workflow_status = 'finalized' OR reports.published_at IS NOT NULL)
  ) archived_report_bindings ON TRUE
`;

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
    const requestedRecentLimit = Number.parseInt(searchParams.get('recent_limit') ?? '12', 10);
    const recentLimit = Number.isFinite(requestedRecentLimit)
      ? Math.min(Math.max(requestedRecentLimit, 1), 48)
      : 12;
    const [latestByCameraRows, recentGalleryRows, reviewQueueRows, archivedEvidenceRows, summaryCounts] = await Promise.all([
      query<SnapshotSummaryRow>(
        `SELECT DISTINCT ON (snapshots.camera_id)
           snapshots.*,
           cameras.name AS camera_name,
           ${SNAPSHOT_REPORT_USAGE_SELECT}
         FROM camera_snapshots snapshots
         INNER JOIN cameras
           ON cameras.id = snapshots.camera_id
         ${SNAPSHOT_REPORT_USAGE_JOINS}
         WHERE snapshots.site_id = $1
           AND snapshots.capture_status = 'captured'
           AND snapshots.deleted_at IS NULL
         ORDER BY snapshots.camera_id ASC, snapshots.captured_at DESC`,
        [id],
      ),
      query<SnapshotSummaryRow>(
        `SELECT
           snapshots.*,
           cameras.name AS camera_name,
           ${SNAPSHOT_REPORT_USAGE_SELECT}
         FROM camera_snapshots snapshots
         INNER JOIN cameras
           ON cameras.id = snapshots.camera_id
         ${SNAPSHOT_REPORT_USAGE_JOINS}
         WHERE snapshots.site_id = $1
           AND snapshots.capture_status = 'captured'
           AND snapshots.deleted_at IS NULL
           AND snapshots.visibility_state IN ('gallery', 'report_selected')
           AND NOT EXISTS (
             SELECT 1
             FROM report_snapshot_selections selections
             INNER JOIN reports
               ON reports.id = selections.report_id
             WHERE selections.snapshot_id = snapshots.id
               AND (reports.workflow_status = 'finalized' OR reports.published_at IS NOT NULL)
           )
         ORDER BY snapshots.captured_at DESC
         LIMIT $2`,
        [id, recentLimit],
      ),
      query<SnapshotSummaryRow>(
        `SELECT
           snapshots.*,
           cameras.name AS camera_name,
           ${SNAPSHOT_REPORT_USAGE_SELECT}
         FROM camera_snapshots snapshots
         INNER JOIN cameras
           ON cameras.id = snapshots.camera_id
         ${SNAPSHOT_REPORT_USAGE_JOINS}
         WHERE snapshots.site_id = $1
           AND snapshots.capture_status = 'captured'
           AND snapshots.deleted_at IS NULL
           AND snapshots.visibility_state = 'transient'
         ORDER BY snapshots.captured_at DESC
         LIMIT $2`,
        [id, recentLimit],
      ),
      query<SnapshotSummaryRow>(
        `SELECT
           snapshots.*,
           cameras.name AS camera_name,
           ${SNAPSHOT_REPORT_USAGE_SELECT}
         FROM camera_snapshots snapshots
         INNER JOIN cameras
           ON cameras.id = snapshots.camera_id
         ${SNAPSHOT_REPORT_USAGE_JOINS}
         WHERE snapshots.site_id = $1
           AND snapshots.capture_status = 'captured'
           AND snapshots.deleted_at IS NULL
           AND EXISTS (
             SELECT 1
             FROM report_snapshot_selections selections
             INNER JOIN reports
               ON reports.id = selections.report_id
             WHERE selections.snapshot_id = snapshots.id
               AND (reports.workflow_status = 'finalized' OR reports.published_at IS NOT NULL)
           )
         ORDER BY snapshots.captured_at DESC
         LIMIT $2`,
        [id, recentLimit],
      ),
      queryOne<{
        total_captured: string | number;
        cameras_with_captured_snapshots: string | number;
      }>(
        `SELECT
           COUNT(*) FILTER (WHERE capture_status = 'captured' AND deleted_at IS NULL) AS total_captured,
           COUNT(DISTINCT camera_id) FILTER (WHERE capture_status = 'captured' AND deleted_at IS NULL) AS cameras_with_captured_snapshots
         FROM camera_snapshots
         WHERE site_id = $1`,
        [id],
      ),
    ]);

    const payload: SiteSnapshotSummary = {
      site_id: id,
      latest_by_camera: latestByCameraRows.map(addPreviewUrl),
      recent_gallery: recentGalleryRows.map(addPreviewUrl),
      review_queue: reviewQueueRows.map(addPreviewUrl),
      archived_evidence: archivedEvidenceRows.map(addPreviewUrl),
      total_captured: Number(summaryCounts?.total_captured ?? 0),
      cameras_with_captured_snapshots: Number(summaryCounts?.cameras_with_captured_snapshots ?? 0),
    };

    return ok(payload);
  } catch (err) {
    return serverError(err);
  }
});
