import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"

const {
  actor,
  getAuthenticatedActor,
  queryOne,
  requireActorPermission,
  requireActorSiteAccess,
  requireAuth,
} = vi.hoisted(() => ({
  actor: {
    userId: "admin-1",
    role: "admin",
    companyId: "company-1",
    assignedSiteIds: ["site-1"],
  },
  getAuthenticatedActor: vi.fn(),
  queryOne: vi.fn(),
  requireActorPermission: vi.fn(),
  requireActorSiteAccess: vi.fn(),
  requireAuth: vi.fn(),
}))

vi.mock("@/lib/auth/resource-access", () => ({
  getAuthenticatedActor,
  requireActorPermission,
  requireActorSiteAccess,
}))

vi.mock("@/lib/db", () => ({
  queryOne,
}))

vi.mock("@/lib/require-auth", () => ({
  requireAuth,
}))

requireAuth.mockImplementation((handler: (...args: unknown[]) => Promise<Response>) => {
  return (req: NextRequest, ctx: { params: Promise<{ id: string }> }) =>
    handler(
      {
        userId: actor.userId,
        email: "admin@example.com",
        privilege: actor.role,
        sid: "session-1",
        tokenType: "access",
      },
      req,
      ctx,
    )
})

let getRouteHandler: ((req: NextRequest, ctx: { params: Promise<{ id: string }> }) => Promise<Response>) | null =
  null

describe("GET /api/cameras/[id]/live/status", () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    process.env.MEDIA_RELAY_URL = "http://media-relay.internal:8888"
    process.env.MEDIA_RELAY_METRICS_PORT = "9998"
    process.env.MEDIA_RELAY_CAMERA_ID = "camera-1"
    process.env.MEDIA_RELAY_PATH = "reolink-test"
    getAuthenticatedActor.mockResolvedValue(actor)
    requireActorPermission.mockReturnValue(null)
    requireActorSiteAccess.mockReturnValue(null)
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          [
            'paths{name="reolink-test",state="ready"} 1',
            'hls_muxers{name="reolink-test"} 1',
            'rtsp_sessions{id="publisher-1",path="reolink-test",remoteAddr="127.0.0.1:55555",state="publish"} 1',
          ].join("\n"),
          {
            status: 200,
            headers: {
              "content-type": "text/plain",
            },
          },
        ),
      ),
    )

    getRouteHandler = (await import("@/app/api/cameras/[id]/live/status/route")).GET
  })

  it("reports an active live session from MediaMTX metrics", async () => {
    queryOne.mockResolvedValueOnce({
      id: "camera-1",
      site_id: "site-1",
    })

    const response = await getRouteHandler!(
      new NextRequest("http://localhost/api/cameras/camera-1/live/status"),
      {
        params: Promise.resolve({ id: "camera-1" }),
      },
    )

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({
      data: {
        path: "reolink-test",
        pathState: "ready",
        pathReady: true,
        publisherSessionCount: 1,
        hlsMuxerActive: true,
        liveSessionActive: true,
        metricsAvailable: true,
        metricsError: null,
      },
    })
    expect(fetch).toHaveBeenCalledWith("http://media-relay.internal:9998/metrics", {
      cache: "no-store",
    })
  })

  it("reports the path as offline when only the always-available segment remains", async () => {
    queryOne.mockResolvedValueOnce({
      id: "camera-1",
      site_id: "site-1",
    })

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          [
            'paths{name="reolink-test",state="ready"} 1',
            'hls_muxers{name="reolink-test"} 1',
          ].join("\n"),
          { status: 200 },
        ),
      ),
    )

    const response = await getRouteHandler!(
      new NextRequest("http://localhost/api/cameras/camera-1/live/status"),
      {
        params: Promise.resolve({ id: "camera-1" }),
      },
    )

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({
      data: {
        path: "reolink-test",
        pathState: "ready",
        pathReady: true,
        publisherSessionCount: 0,
        hlsMuxerActive: true,
        liveSessionActive: false,
        metricsAvailable: true,
        metricsError: null,
      },
    })
  })

  it("degrades health probing when relay metrics are unavailable", async () => {
    queryOne.mockResolvedValueOnce({
      id: "camera-1",
      site_id: "site-1",
    })

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(null, {
          status: 502,
        }),
      ),
    )

    const response = await getRouteHandler!(
      new NextRequest("http://localhost/api/cameras/camera-1/live/status"),
      {
        params: Promise.resolve({ id: "camera-1" }),
      },
    )

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({
      data: {
        path: "reolink-test",
        pathState: null,
        pathReady: null,
        publisherSessionCount: null,
        hlsMuxerActive: null,
        liveSessionActive: null,
        metricsAvailable: false,
        metricsError: "Live stream relay metrics are unavailable.",
      },
    })
  })
})
