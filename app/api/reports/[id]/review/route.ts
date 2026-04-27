import { NextRequest } from 'next/server';

import { forbidden, notFound, ok, serverError, badRequest } from '@/lib/api';
import { hasPermission } from '@/lib/auth/permissions';
import {
  getAuthenticatedActor,
  requireActorSiteAccess,
} from '@/lib/auth/resource-access';
import { queryOne } from '@/lib/db';
import { isManagerRole } from '@/lib/jobsite-workflow';
import { requireAuth, type RouteContext } from '@/lib/require-auth';
import type { Report } from '@/lib/types';

type ReviewAction = 'review' | 'finalize';

interface ReviewRequestBody {
  action?: ReviewAction;
  file_size?: string | null;
  metadata?: Record<string, unknown>;
  report_path?: string | null;
}

function normalizeAction(value: string | undefined): ReviewAction | null {
  if (value === 'review' || value === 'finalize') {
    return value;
  }

  return null;
}

function mergeMetadata(
  currentValue: Report['metadata'],
  nextValue: ReviewRequestBody['metadata'],
): Record<string, unknown> {
  return {
    ...((currentValue && typeof currentValue === 'object') ? currentValue : {}),
    ...((nextValue && typeof nextValue === 'object') ? nextValue : {}),
  };
}

// POST /api/reports/[id]/review
export const POST = requireAuth(async (session, req: NextRequest, { params }: RouteContext) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const isManager = Boolean(actor && isManagerRole(actor.role));
    const canReviewAssigned = Boolean(
      actor && hasPermission(actor.role, 'review_assigned_inspections'),
    );

    if (!actor || (!isManager && !canReviewAssigned)) {
      return forbidden('Forbidden');
    }

    const { id } = await params;
    const existingReport = await queryOne<Report>('SELECT * FROM reports WHERE id = $1', [id]);
    if (!existingReport) return notFound('Report not found');

    const accessError = requireActorSiteAccess(actor, existingReport.site_id);
    if (accessError) {
      return accessError;
    }

    const body = (await req.json().catch(() => ({}))) as ReviewRequestBody;
    const action = normalizeAction(body.action);
    if (!action) {
      return badRequest('action must be either review or finalize');
    }

    if (existingReport.workflow_status === 'cancelled') {
      return badRequest('Cancelled reports cannot be reviewed.');
    }

    if (action === 'review' && existingReport.workflow_status === 'finalized') {
      return badRequest('Finalized reports cannot be moved back to reviewed.');
    }

    if (
      !isManager &&
      existingReport.assigned_inspector_user_id &&
      existingReport.assigned_inspector_user_id !== session.userId
    ) {
      return forbidden('Only the assigned inspector can review this report.');
    }

    if (
      action === 'review' &&
      existingReport.reviewed_by_user_id &&
      existingReport.reviewed_by_user_id !== session.userId
    ) {
      return badRequest('This inspection has already been reviewed by another inspector.');
    }

    if (
      !isManager &&
      action === 'finalize' &&
      existingReport.reviewed_by_user_id &&
      existingReport.reviewed_by_user_id !== session.userId
    ) {
      return badRequest('This inspection has already been reviewed by another inspector.');
    }

    if (action === 'finalize' && existingReport.workflow_status === 'finalized') {
      return ok(existingReport);
    }

    const now = new Date().toISOString();
    const reviewedByUserId = existingReport.reviewed_by_user_id ?? session.userId;
    const reviewedAt = existingReport.reviewed_at ?? now;
    const finalizedAt =
      action === 'finalize' ? existingReport.finalized_at ?? now : null;
    const nextWorkflowStatus = action === 'finalize' ? 'finalized' : 'reviewed';
    const nextReportPath =
      body.report_path !== undefined ? body.report_path : existingReport.report_path;
    const nextFileSize =
      body.file_size !== undefined ? body.file_size : existingReport.file_size;
    const nextMetadata = mergeMetadata(existingReport.metadata, body.metadata);

    const row = await queryOne<Report>(
      `UPDATE reports
       SET workflow_status = $1,
           reviewed_at = $2,
           reviewed_by_user_id = $3,
           finalized_at = $4,
           report_path = $5,
           file_size = $6,
           metadata = $7
       WHERE id = $8
       RETURNING *`,
      [
        nextWorkflowStatus,
        reviewedAt,
        reviewedByUserId,
        finalizedAt,
        nextReportPath ?? null,
        nextFileSize ?? null,
        nextMetadata,
        id,
      ],
    );

    if (!row) return notFound('Report not found');
    return ok(row);
  } catch (err) {
    return serverError(err);
  }
});
