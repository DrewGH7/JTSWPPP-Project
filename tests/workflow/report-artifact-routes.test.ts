import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"

const {
  actor,
  getAuthenticatedActor,
  queryOne,
  requireActorPermission,
  requireActorSiteAccess,
  uploadObject,
  downloadObject,
} = vi.hoisted(() => ({
  actor: {
    userId: "inspector-1",
    role: "inspector",
    assignedSiteIds: ["site-1"],
  },
  getAuthenticatedActor: vi.fn(),
  queryOne: vi.fn(),
  requireActorPermission: vi.fn(),
  requireActorSiteAccess: vi.fn(),
  uploadObject: vi.fn(),
  downloadObject: vi.fn(),
}))

vi.mock("@/lib/auth/resource-access", () => ({
  getAuthenticatedActor,
  requireActorPermission,
  requireActorSiteAccess,
}))

vi.mock("@/lib/db", () => ({
  queryOne,
}))

vi.mock("@/lib/object-storage", () => ({
  uploadObject,
  downloadObject,
}))

vi.mock("@/lib/require-auth", () => ({
  requireAuth: (handler: (...args: unknown[]) => Promise<Response>) =>
    async (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) =>
      handler({ userId: actor.userId }, req, ctx),
}))

import { POST as CREATE_REPORT_ARTIFACT } from "@/app/api/reports/[id]/artifact/route"
import { GET as GET_REPORT_CONTENT } from "@/app/api/reports/[id]/content/route"
import { GET as GET_PUBLIC_REPORT } from "@/app/api/public/reports/[id]/route"

describe("report artifact routes", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getAuthenticatedActor.mockResolvedValue(actor)
    requireActorPermission.mockReturnValue(null)
    requireActorSiteAccess.mockReturnValue(null)
    uploadObject.mockResolvedValue({
      bucket: "snapshots",
      key: "dev/sites/site-1/reports/report-1/artifacts/report-1.pdf",
    })
    downloadObject.mockResolvedValue({
      bucket: "snapshots",
      key: "dev/sites/site-1/reports/report-1/artifacts/report-1.pdf",
      payload: new Uint8Array([1, 2, 3]),
      contentType: "application/pdf",
    })
    process.env.AI_WORKER_URL = "http://ai-worker.internal"
    process.env.STORAGE_KEY_PREFIX = "dev"
    vi.stubGlobal("fetch", vi.fn())
  })

  it("generates and persists a report artifact through the authenticated route", async () => {
    queryOne
      .mockResolvedValueOnce({
        id: "report-1",
        site_id: "site-1",
        name: "Weekly Inspection",
        workflow_status: "reviewed",
        assigned_inspector_user_id: "inspector-1",
        metadata: {},
      })
      .mockResolvedValueOnce({
        id: "report-1",
        site_id: "site-1",
        name: "Weekly Inspection",
        report_path: "/api/reports/report-1/content",
        file_size: "3 B",
        metadata: {
          pdfArtifact: {
            storageKey: "dev/sites/site-1/reports/report-1/artifacts/report-1.pdf",
            storageBucket: "snapshots",
            mimeType: "application/pdf",
            fileName: "weekly-inspection.pdf",
            generatedAt: "2026-04-09T00:00:00.000Z",
            byteSize: 3,
            source: "ai-worker",
          },
        },
      })

    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(new Uint8Array([1, 2, 3]), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
        },
      }),
    )

    const response = await CREATE_REPORT_ARTIFACT(
      new NextRequest("http://localhost/api/reports/report-1/artifact", {
        method: "POST",
        body: JSON.stringify({
          metadata: { project_name: "Weekly Inspection" },
          inspection_report: [{ id: 1, status: "YES" }],
          corrections: {},
        }),
      }),
      {
        params: Promise.resolve({ id: "report-1" }),
      },
    )

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toMatchObject({
      data: {
        fileUrl: "/api/reports/report-1/content",
        fileSize: "3 B",
      },
    })

    expect(uploadObject).toHaveBeenCalledOnce()
    expect(queryOne).toHaveBeenLastCalledWith(
      expect.stringContaining("UPDATE reports"),
      expect.arrayContaining(["/api/reports/report-1/content"]),
    )
  })

  it("serves authenticated report content from stored artifact metadata", async () => {
    queryOne.mockResolvedValueOnce({
      id: "report-1",
      site_id: "site-1",
      name: "Weekly Inspection",
      report_path: "/api/reports/report-1/content",
      metadata: {
        pdfArtifact: {
          storageKey: "dev/sites/site-1/reports/report-1/artifacts/report-1.pdf",
          storageBucket: "snapshots",
          mimeType: "application/pdf",
          fileName: "weekly-inspection.pdf",
          generatedAt: "2026-04-09T00:00:00.000Z",
          byteSize: 3,
          source: "ai-worker",
        },
      },
    })

    const response = await GET_REPORT_CONTENT(
      new NextRequest("http://localhost/api/reports/report-1/content"),
      {
        params: Promise.resolve({ id: "report-1" }),
      },
    )

    expect(response.status).toBe(200)
    expect(response.headers.get("Content-Type")).toBe("application/pdf")
    expect(response.headers.get("Content-Disposition")).toContain(
      'weekly-inspection.pdf',
    )
  })

  it("returns a public content route when a published finalized report uses stored artifact metadata", async () => {
    queryOne.mockResolvedValueOnce({
      id: "report-1",
      name: "Weekly Inspection",
      site_id: "site-1",
      site_name: "Public Jobsite",
      generated_at: "2026-04-09T00:00:00.000Z",
      submitted_at: "2026-04-09T00:00:00.000Z",
      finalized_at: "2026-04-09T01:00:00.000Z",
      published_at: "2026-04-09T02:00:00.000Z",
      workflow_status: "finalized",
      report_path: "/api/reports/report-1/content",
      metadata: {
        pdfArtifact: {
          storageKey: "dev/sites/site-1/reports/report-1/artifacts/report-1.pdf",
          storageBucket: "snapshots",
          mimeType: "application/pdf",
          fileName: "weekly-inspection.pdf",
          generatedAt: "2026-04-09T00:00:00.000Z",
          byteSize: 3,
          source: "ai-worker",
        },
      },
    })

    const response = await GET_PUBLIC_REPORT(
      new NextRequest("http://localhost/api/public/reports/report-1"),
      {
        params: Promise.resolve({ id: "report-1" }),
      },
    )

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toMatchObject({
      data: {
        reportAvailable: true,
        fileUrl: "/api/public/reports/report-1/content",
      },
    })
  })
})
