import { NextRequest, NextResponse } from "next/server"

import {
  getAuthenticatedActor,
  requireActorPermission,
  requireActorSiteAccess,
} from "@/lib/auth/resource-access"
import { notFound, serverError } from "@/lib/api"
import { queryOne } from "@/lib/db"
import { downloadObject } from "@/lib/object-storage"
import {
  getReportContentRoute,
  readReportArtifactMetadata,
} from "@/lib/report-artifacts"
import { requireAuth, type RouteContext } from "@/lib/require-auth"
import type { Report } from "@/lib/types"

type ReportContentRow = Pick<
  Report,
  "id" | "site_id" | "name" | "report_path" | "metadata"
>

export const GET = requireAuth(
  async (session, req: NextRequest, { params }: RouteContext) => {
    try {
      const actor = await getAuthenticatedActor(session)
      const permissionError = requireActorPermission(actor, "download_reports")
      if (permissionError) {
        return permissionError
      }

      const { id } = await params
      const report = await queryOne<ReportContentRow>(
        `SELECT id, site_id, name, report_path, metadata
         FROM reports
         WHERE id = $1`,
        [id],
      )

      if (!report) {
        return notFound("Report not found")
      }

      const accessError = requireActorSiteAccess(actor, report.site_id)
      if (accessError) {
        return accessError
      }

      const artifact = readReportArtifactMetadata(report.metadata)
      if (!artifact) {
        if (
          report.report_path &&
          report.report_path !== getReportContentRoute(report.id)
        ) {
          return NextResponse.redirect(new URL(report.report_path, req.url))
        }

        return notFound("Report artifact is not available yet.")
      }

      const storedObject = await downloadObject({
        key: artifact.storageKey,
        bucket: artifact.storageBucket,
      })
      const payload = new Uint8Array(storedObject.payload.byteLength)
      payload.set(storedObject.payload)

      return new NextResponse(payload.buffer, {
        headers: {
          "Cache-Control": "private, max-age=300",
          "Content-Disposition": `inline; filename="${artifact.fileName}"`,
          "Content-Type": artifact.mimeType,
        },
      })
    } catch (err) {
      return serverError(err)
    }
  },
)
