import { NextRequest } from 'next/server';

import {
  getAuthenticatedActor,
  requireActorPermission,
  requireActorSiteAccess,
} from '@/lib/auth/resource-access';
import { badRequest, notFound, ok, serverError } from '@/lib/api';
import { queryOne } from '@/lib/db';
import { requireAuth, type RouteContext } from '@/lib/require-auth';
import type { Report } from '@/lib/types';

function canPublishReport(report: Report): boolean {
  return (
    report.workflow_status === 'finalized' &&
    Boolean(report.finalized_at) &&
    Boolean(report.report_path)
  );
}

// POST /api/reports/[id]/publish
export const POST = requireAuth(async (session, _req: NextRequest, { params }: RouteContext) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'publish_public_reports');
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

    if (!canPublishReport(existingReport)) {
      return badRequest('Only finalized reports with a report_path can be published.');
    }

    const row = await queryOne<Report>(
      `UPDATE reports
       SET published_at = now(), published_by_user_id = $1
       WHERE id = $2
       RETURNING *`,
      [session.userId, id],
    );

    if (!row) return notFound('Report not found');
    return ok(row);
  } catch (err) {
    return serverError(err);
  }
});

// DELETE /api/reports/[id]/publish
export const DELETE = requireAuth(async (session, _req: NextRequest, { params }: RouteContext) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'publish_public_reports');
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

    const row = await queryOne<Report>(
      `UPDATE reports
       SET published_at = NULL, published_by_user_id = NULL
       WHERE id = $1
       RETURNING *`,
      [id],
    );

    if (!row) return notFound('Report not found');
    return ok(row);
  } catch (err) {
    return serverError(err);
  }
});
