import { NextRequest } from 'next/server';

import {
  getAuthenticatedActor,
  requireActorPermission,
  requireActorSiteAccess,
} from '@/lib/auth/resource-access';
import { badRequest, forbidden, notFound, ok, serverError } from '@/lib/api';
import { query, queryOne } from '@/lib/db';
import { deleteObject } from '@/lib/object-storage';
import { readReportArtifactMetadata } from '@/lib/report-artifacts';
import { requireAuth, type RouteContext } from '@/lib/require-auth';
import type { Report, ReportWorkflowStatus, UpdateReport } from '@/lib/types';

function parseWorkflowStatus(
  value: string | undefined,
): ReportWorkflowStatus | null {
  if (!value) {
    return null;
  }

  const normalized = value.trim().toLowerCase();
  if (
    normalized === 'draft' ||
    normalized === 'pending_review' ||
    normalized === 'reviewed' ||
    normalized === 'finalized' ||
    normalized === 'cancelled'
  ) {
    return normalized;
  }

  return null;
}

export const GET = requireAuth(async (session, _req: NextRequest, { params }: RouteContext) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'view_reports');
    if (permissionError) {
      return permissionError;
    }

    const { id } = await params;
    const row = await queryOne<Report>('SELECT * FROM reports WHERE id = $1', [id]);
    if (!row) return notFound('Report not found');

    const accessError = requireActorSiteAccess(actor, row.site_id);
    if (accessError) {
      return accessError;
    }

    return ok(row);
  } catch (err) {
    return serverError(err);
  }
});

export const PUT = requireAuth(async (session, req: NextRequest, { params }: RouteContext) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'manage_reports');
    if (permissionError) {
      return permissionError;
    }

    const { id } = await params;
    const existingReport = await queryOne<Report>('SELECT * FROM reports WHERE id = $1', [id]);
    if (!existingReport) return notFound('Report not found');

    const accessError = requireActorSiteAccess(actor, existingReport.site_id);
    if (accessError) {
      return accessError;
    }

    const body: UpdateReport = await req.json();
    const nextWorkflowStatus =
      body.workflow_status !== undefined
        ? parseWorkflowStatus(body.workflow_status)
        : null;

    if (body.workflow_status !== undefined && !nextWorkflowStatus) {
      return badRequest(
        'workflow_status must be one of draft, pending_review, reviewed, finalized, cancelled',
      );
    }

    const fields: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    const allowed: (keyof UpdateReport)[] = [
      'name',
      'file_size',
      'report_path',
      'metadata',
    ];

    for (const key of allowed) {
      if (body[key] !== undefined) {
        fields.push(`${key} = $${idx++}`);
        values.push(body[key]);
      }
    }

    if (nextWorkflowStatus) {
      fields.push(`workflow_status = $${idx++}`);
      values.push(nextWorkflowStatus);

      const submittedAt =
        body.submitted_at ??
        (nextWorkflowStatus === 'pending_review'
          ? new Date().toISOString()
          : null);
      const reviewedAt =
        body.reviewed_at ??
        (nextWorkflowStatus === 'reviewed' || nextWorkflowStatus === 'finalized'
          ? new Date().toISOString()
          : null);
      const reviewedByUserId =
        nextWorkflowStatus === 'reviewed' || nextWorkflowStatus === 'finalized'
          ? (body.reviewed_by_user_id ?? session.userId)
          : null;
      const finalizedAt =
        body.finalized_at ??
        (nextWorkflowStatus === 'finalized' ? new Date().toISOString() : null);

      fields.push(`submitted_at = $${idx++}`);
      values.push(submittedAt);
      fields.push(`reviewed_at = $${idx++}`);
      values.push(reviewedAt);
      fields.push(`reviewed_by_user_id = $${idx++}`);
      values.push(reviewedByUserId);
      fields.push(`finalized_at = $${idx++}`);
      values.push(finalizedAt);
    } else {
      if (body.submitted_at !== undefined) {
        fields.push(`submitted_at = $${idx++}`);
        values.push(body.submitted_at);
      }

      if (body.reviewed_at !== undefined) {
        fields.push(`reviewed_at = $${idx++}`);
        values.push(body.reviewed_at);
      }

      if (body.reviewed_by_user_id !== undefined) {
        fields.push(`reviewed_by_user_id = $${idx++}`);
        values.push(body.reviewed_by_user_id);
      }

      if (body.finalized_at !== undefined) {
        fields.push(`finalized_at = $${idx++}`);
        values.push(body.finalized_at);
      }
    }

    if (!fields.length) {
      return ok(existingReport);
    }

    values.push(id);
    const row = await queryOne<Report>(
      `UPDATE reports
       SET ${fields.join(', ')}
       WHERE id = $${idx}
       RETURNING *`,
      values,
    );

    if (!row) return notFound('Report not found');
    return ok(row);
  } catch (err) {
    return serverError(err);
  }
});

export const DELETE = requireAuth(async (session, _req: NextRequest, { params }: RouteContext) => {
  try {
    const actor = await getAuthenticatedActor(session);
    if (!actor || (actor.role !== 'admin' && actor.role !== 'super_admin')) {
      return forbidden('Only admins and super admins can delete finalized reports.');
    }

    const { id } = await params;
    const existingReport = await queryOne<Report>('SELECT * FROM reports WHERE id = $1', [id]);
    if (!existingReport) return notFound('Report not found');

    const accessError = requireActorSiteAccess(actor, existingReport.site_id);
    if (accessError) {
      return accessError;
    }

    const artifact = readReportArtifactMetadata(existingReport.metadata ?? undefined);
    let artifactCleanupWarning: string | null = null;
    if (artifact) {
      try {
        await deleteObject({
          key: artifact.storageKey,
          bucket: artifact.storageBucket,
        });
      } catch (error) {
        artifactCleanupWarning =
          error instanceof Error ? error.message : 'Stored report artifact could not be deleted.';
        console.warn(
          `[reports.delete] Unable to remove stored artifact for report ${existingReport.id}:`,
          error,
        );
      }
    }

    const rows = await query<Report>('DELETE FROM reports WHERE id = $1 RETURNING id', [id]);
    if (!rows.length) return notFound('Report not found');
    return ok({ deleted: true, id, artifactCleanupWarning });
  } catch (err) {
    return serverError(err);
  }
});
