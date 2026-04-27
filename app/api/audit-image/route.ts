import { NextRequest, NextResponse } from "next/server"

import { badRequest, forbidden, notFound, serverError } from "@/lib/api"
import { hasPermission } from "@/lib/auth/permissions"
import {
  getAuthenticatedActor,
  requireActorSiteAccess,
} from "@/lib/auth/resource-access"
import { queryOne } from "@/lib/db"
import { isManagerRole } from "@/lib/jobsite-workflow"
import { requireAuth } from "@/lib/require-auth"
import type { Report } from "@/lib/types"

interface AuditImageWorkerResponse {
  status?: string
  analysis?: Record<string, unknown>
  detail?: string
  error?: string
}

type AuditImageReportRow = Pick<
  Report,
  "id" | "site_id" | "assigned_inspector_user_id" | "workflow_status"
>

function parseWorkerPayload(text: string): AuditImageWorkerResponse | null {
  if (!text.trim()) {
    return null
  }

  try {
    return JSON.parse(text) as AuditImageWorkerResponse
  } catch {
    return null
  }
}

function formatWorkerTarget(aiWorkerUrl: string): string {
  try {
    const parsed = new URL(aiWorkerUrl)
    return `${parsed.hostname}${parsed.port ? `:${parsed.port}` : ""}`
  } catch {
    return aiWorkerUrl
  }
}

export const POST = requireAuth(async (session, req: NextRequest) => {
  try {
    const actor = await getAuthenticatedActor(session)
    if (!actor || !hasPermission(actor.role, "use_ai_report_generate")) {
      return forbidden("Forbidden")
    }

    const formData = await req.formData()
    const reportId = formData.get("report_id")?.toString().trim() || ""
    const siteId = formData.get("site_id")?.toString().trim() || ""
    const files = formData
      .getAll("files")
      .filter((entry): entry is File => entry instanceof File)

    if (!reportId) {
      return badRequest("report_id is required.")
    }

    if (!siteId) {
      return badRequest("site_id is required.")
    }

    if (files.length === 0) {
      return badRequest("At least one image file is required.")
    }

    const report = await queryOne<AuditImageReportRow>(
      `SELECT id, site_id, assigned_inspector_user_id, workflow_status
       FROM reports
       WHERE id = $1`,
      [reportId],
    )

    if (!report) {
      return notFound("Report not found")
    }

    if (report.site_id !== siteId) {
      return badRequest("The selected report does not belong to this jobsite.")
    }

    const accessError = requireActorSiteAccess(actor, report.site_id)
    if (accessError) {
      return accessError
    }

    if (
      !isManagerRole(actor.role) &&
      report.assigned_inspector_user_id &&
      report.assigned_inspector_user_id !== session.userId
    ) {
      return forbidden("Only the assigned inspector can analyze this report.")
    }

    if (report.workflow_status === "cancelled") {
      return badRequest("Cancelled reports cannot run AI analysis.")
    }

    const aiWorkerUrl = process.env.AI_WORKER_URL?.trim()
    if (!aiWorkerUrl) {
      return NextResponse.json(
        { error: "AI worker is not configured yet." },
        { status: 503 },
      )
    }

    const workerFormData = new FormData()
    for (const file of files) {
      workerFormData.append("files", file)
    }

    const workerEndpoint = `${aiWorkerUrl.replace(/\/$/, "")}/audit-image`
    let workerResponse: Response

    try {
      workerResponse = await fetch(workerEndpoint, {
        method: "POST",
        body: workerFormData,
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

    const workerBody = await workerResponse.text().catch(() => "")
    const workerPayload = parseWorkerPayload(workerBody)

    if (!workerResponse.ok) {
      return NextResponse.json(
        {
          error:
            workerPayload?.error?.trim() ||
            workerPayload?.detail?.trim() ||
            workerBody.trim() ||
            "AI worker failed to analyze the uploaded images.",
        },
        { status: 502 },
      )
    }

    if (!workerPayload) {
      return NextResponse.json(
        { error: "AI worker returned an invalid response payload." },
        { status: 502 },
      )
    }

    if (workerPayload.status === "error") {
      return NextResponse.json(
        {
          error:
            workerPayload.error?.trim() ||
            workerPayload.detail?.trim() ||
            "AI worker analysis failed.",
        },
        { status: 502 },
      )
    }

    if (!workerPayload.analysis || typeof workerPayload.analysis !== "object") {
      return NextResponse.json(
        { error: "AI worker returned no analysis payload." },
        { status: 502 },
      )
    }

    return NextResponse.json(workerPayload, { status: 200 })
  } catch (err) {
    return serverError(err)
  }
})
