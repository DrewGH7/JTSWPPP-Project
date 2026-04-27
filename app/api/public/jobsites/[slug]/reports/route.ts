import { NextRequest } from 'next/server';

import { notFound, ok, serverError } from '@/lib/api';
import { query, queryOne } from '@/lib/db';
import {
  getPublicReportContentRoute,
  readReportArtifactMetadata,
} from '@/lib/report-artifacts';

interface PublicJobsiteRow {
  id: string;
  name: string;
  public_slug: string;
}

interface PublicReportRow {
  id: string;
  name: string;
  type: string;
  format: string;
  file_size?: string | null;
  generated_at: string;
  submitted_at?: string | null;
  finalized_at?: string | null;
  published_at?: string | null;
  report_path?: string | null;
  metadata?: Record<string, unknown> | null;
}

// GET /api/public/jobsites/[slug]/reports
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await params;
    const jobsite = await queryOne<PublicJobsiteRow>(
      `SELECT id, name, public_slug
       FROM sites
       WHERE public_slug = $1`,
      [slug],
    );

    if (!jobsite) {
      return notFound('Public jobsite not found');
    }

    const reports = await query<PublicReportRow>(
      `SELECT
         id,
         name,
         type,
         format,
         file_size,
         generated_at,
         submitted_at,
         finalized_at,
         published_at,
         report_path,
         metadata
       FROM reports
       WHERE site_id = $1
         AND workflow_status = 'finalized'
         AND published_at IS NOT NULL
       ORDER BY COALESCE(finalized_at, generated_at) DESC`,
      [jobsite.id],
    );

    return ok({
      jobsite: {
        title: jobsite.name,
        slug: jobsite.public_slug,
      },
      reports: reports.map((report) => ({
        id: report.id,
        name: report.name,
        type: report.type,
        format: report.format,
        size: report.file_size ?? undefined,
        generatedAt: report.generated_at,
        submittedAt: report.submitted_at ?? undefined,
        finalizedAt: report.finalized_at ?? undefined,
        publishedAt: report.published_at ?? undefined,
        fileUrl: report.report_path
          ? readReportArtifactMetadata(report.metadata ?? undefined)
            ? getPublicReportContentRoute(report.id)
            : report.report_path
          : undefined,
      })),
    });
  } catch (err) {
    return serverError(err);
  }
}
