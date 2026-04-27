import { NextRequest } from 'next/server';

import { notFound, ok, serverError } from '@/lib/api';
import { queryOne } from '@/lib/db';
import {
  getPublicReportContentRoute,
  readReportArtifactMetadata,
} from '@/lib/report-artifacts';

interface PublicReportLookupRow {
  id: string;
  name: string;
  site_id: string;
  site_name: string;
  generated_at: string;
  submitted_at?: string | null;
  finalized_at?: string | null;
  published_at?: string | null;
  workflow_status?: string | null;
  report_path?: string | null;
  metadata?: Record<string, unknown> | null;
}

function isPublishedFinalReport(report: PublicReportLookupRow): boolean {
  return (
    report.workflow_status === 'finalized' &&
    Boolean(report.finalized_at) &&
    Boolean(report.published_at) &&
    Boolean(report.report_path)
  );
}

// GET /api/public/reports/[id]
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const report = await queryOne<PublicReportLookupRow>(
      `SELECT
         reports.id,
         reports.name,
         reports.site_id,
         reports.generated_at,
         reports.submitted_at,
         reports.finalized_at,
         reports.published_at,
         reports.workflow_status,
         reports.report_path,
         reports.metadata,
         sites.name AS site_name
       FROM reports
       INNER JOIN sites ON sites.id = reports.site_id
       WHERE reports.id = $1`,
      [id],
    );

    if (!report) {
      return notFound('Public report not found');
    }

    if (!isPublishedFinalReport(report)) {
      return ok({
        jobsiteTitle: report.site_name,
        submittedAt: report.submitted_at ?? report.generated_at,
        statusLabel: 'Inspection report pending',
        reportAvailable: false,
      });
    }

    return ok({
      id: report.id,
      name: report.name,
      jobsiteTitle: report.site_name,
      submittedAt: report.submitted_at ?? report.generated_at,
      finalizedAt: report.finalized_at,
      statusLabel: 'Finalized',
      reportAvailable: true,
      fileUrl: readReportArtifactMetadata(report.metadata ?? undefined)
        ? getPublicReportContentRoute(report.id)
        : report.report_path,
    });
  } catch (err) {
    return serverError(err);
  }
}
