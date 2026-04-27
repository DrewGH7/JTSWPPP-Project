import { NextRequest, NextResponse } from "next/server"

import { notFound, serverError } from "@/lib/api"
import { queryOne } from "@/lib/db"
import { downloadObject } from "@/lib/object-storage"
import {
  getPublicReportContentRoute,
  readReportArtifactMetadata,
} from "@/lib/report-artifacts"
import type { Report } from "@/lib/types"

type PublicReportContentRow = Pick<
  Report,
  "id" | "name" | "report_path" | "metadata" | "workflow_status" | "finalized_at" | "published_at"
>

function isPublishedFinalReport(report: PublicReportContentRow): boolean {
  return (
    report.workflow_status === "finalized" &&
    Boolean(report.finalized_at) &&
    Boolean(report.published_at) &&
    Boolean(report.report_path)
  )
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const report = await queryOne<PublicReportContentRow>(
      `SELECT id, name, report_path, metadata, workflow_status, finalized_at, published_at
       FROM reports
       WHERE id = $1`,
      [id],
    )

    if (!report || !isPublishedFinalReport(report)) {
      return notFound("Public report not found")
    }

    const artifact = readReportArtifactMetadata(report.metadata)
    if (!artifact) {
      if (
        report.report_path &&
        report.report_path !== getPublicReportContentRoute(report.id)
      ) {
        return NextResponse.redirect(new URL(report.report_path, req.url))
      }

      return notFound("Public report artifact is not available.")
    }

    const storedObject = await downloadObject({
      key: artifact.storageKey,
      bucket: artifact.storageBucket,
    })
    const payload = new Uint8Array(storedObject.payload.byteLength)
    payload.set(storedObject.payload)

    return new NextResponse(payload.buffer, {
      headers: {
        "Cache-Control": "public, max-age=300",
        "Content-Disposition": `inline; filename="${artifact.fileName}"`,
        "Content-Type": artifact.mimeType,
      },
    })
  } catch (err) {
    return serverError(err)
  }
}
