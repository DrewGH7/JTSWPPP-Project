import { randomUUID } from "node:crypto"

import { NextRequest, NextResponse } from "next/server"

import { badRequest, forbidden, notFound, ok, serverError } from "@/lib/api"
import { hasPermission } from "@/lib/auth/permissions"
import {
  getAuthenticatedActor,
  requireActorSiteAccess,
} from "@/lib/auth/resource-access"
import { queryOne } from "@/lib/db"
import { isManagerRole } from "@/lib/jobsite-workflow"
import { uploadObject } from "@/lib/object-storage"
import {
  buildReportArtifactFileName,
  formatFileSize,
  getReportContentRoute,
  mergeReportArtifactMetadata,
} from "@/lib/report-artifacts"
import { requireAuth, type RouteContext } from "@/lib/require-auth"
import type { Report } from "@/lib/types"

interface GenerateReportArtifactBody {
  metadata?: Record<string, unknown>
  inspection_report?: unknown
  corrections?: Record<string, unknown>
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

function formatWorkerTarget(aiWorkerUrl: string): string {
  try {
    const parsed = new URL(aiWorkerUrl)
    return `${parsed.hostname}${parsed.port ? `:${parsed.port}` : ""}`
  } catch {
    return aiWorkerUrl
  }
}

export const POST = requireAuth(
  async (session, req: NextRequest, { params }: RouteContext) => {
    try {
      const actor = await getAuthenticatedActor(session)
      if (!actor || !hasPermission(actor.role, "use_ai_report_generate")) {
        return forbidden("Forbidden")
      }

      const { id } = await params
      const existingReport = await queryOne<Report>(
        "SELECT * FROM reports WHERE id = $1",
        [id],
      )

      if (!existingReport) {
        return notFound("Report not found")
      }

      const accessError = requireActorSiteAccess(actor, existingReport.site_id)
      if (accessError) {
        return accessError
      }

      if (
        !isManagerRole(actor.role) &&
        existingReport.assigned_inspector_user_id &&
        existingReport.assigned_inspector_user_id !== session.userId
      ) {
        return forbidden("Only the assigned inspector can generate this report artifact.")
      }

      if (existingReport.workflow_status === "cancelled") {
        return badRequest("Cancelled reports cannot generate a finalized PDF artifact.")
      }

      const body = (await req.json().catch(() => ({}))) as GenerateReportArtifactBody
      if (!isPlainObject(body.metadata)) {
        return badRequest("metadata is required to generate a report artifact.")
      }

      if (!Array.isArray(body.inspection_report)) {
        return badRequest("inspection_report is required to generate a report artifact.")
      }

      const aiWorkerUrl = process.env.AI_WORKER_URL?.trim()
      if (!aiWorkerUrl) {
        return NextResponse.json(
          { error: "AI worker is not configured yet." },
          { status: 503 },
        )
      }

      const workerEndpoint = `${aiWorkerUrl.replace(/\/$/, "")}/generate-report`
      let workerResponse: Response

      try {
        workerResponse = await fetch(workerEndpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            metadata: body.metadata,
            inspection_report: body.inspection_report,
            corrections: isPlainObject(body.corrections) ? body.corrections : {},
          }),
          cache: "no-store",
        })
      } catch (error) {
        return NextResponse.json(
          {
            error: `AI worker is unreachable at ${formatWorkerTarget(aiWorkerUrl)}.`,
            detail: error instanceof Error ? error.message : "fetch failed",
          },
          { status: 502 },
        )
      }

      if (!workerResponse.ok) {
        const workerErrorText = await workerResponse.text().catch(() => "")

        return NextResponse.json(
          {
            error:
              workerErrorText.trim() ||
              "AI worker failed to generate a report artifact.",
          },
          { status: 502 },
        )
      }

      const payload = new Uint8Array(await workerResponse.arrayBuffer())
      if (payload.byteLength === 0) {
        return NextResponse.json(
          { error: "AI worker returned an empty report artifact." },
          { status: 502 },
        )
      }

      const generatedAt = new Date().toISOString()
      const fileName = buildReportArtifactFileName(existingReport.name, existingReport.id)
      const keyPrefix =
        process.env.REPORT_STORAGE_KEY_PREFIX?.trim() ||
        process.env.STORAGE_KEY_PREFIX?.trim() ||
        "dev"
      const storageKey = `${keyPrefix}/sites/${existingReport.site_id}/reports/${existingReport.id}/artifacts/${generatedAt.replace(/[:.]/g, "-")}-${randomUUID()}.pdf`
      const uploaded = await uploadObject({
        key: storageKey,
        payload,
        contentType: "application/pdf",
        metadata: {
          report_id: existingReport.id,
          site_id: existingReport.site_id,
          generated_by_user_id: session.userId,
        },
      })

      const nextMetadata = mergeReportArtifactMetadata(existingReport.metadata, {
        storageKey: uploaded.key,
        storageBucket: uploaded.bucket,
        mimeType: "application/pdf",
        fileName,
        generatedAt,
        byteSize: payload.byteLength,
        source: "ai-worker",
      })

      const row = await queryOne<Report>(
        `UPDATE reports
         SET report_path = $1,
             file_size = $2,
             metadata = $3
         WHERE id = $4
         RETURNING *`,
        [
          getReportContentRoute(existingReport.id),
          formatFileSize(payload.byteLength),
          nextMetadata,
          existingReport.id,
        ],
      )

      if (!row) {
        return notFound("Report not found")
      }

      return ok({
        fileUrl: getReportContentRoute(existingReport.id),
        fileSize: row.file_size ?? null,
      })
    } catch (err) {
      return serverError(err)
    }
  },
)
