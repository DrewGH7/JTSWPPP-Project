import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"

const {
  actor,
  getSession,
  getAuthenticatedActor,
  queryOne,
  requireActorPermission,
  requireActorSiteAccess,
  validateActiveAccessSession,
  verifyLiveStreamToken,
} = vi.hoisted(() => ({
  actor: {
    userId: "admin-1",
    role: "admin",
    companyId: "company-1",
    assignedSiteIds: ["site-1"],
  },
  getSession: vi.fn(),
  getAuthenticatedActor: vi.fn(),
  queryOne: vi.fn(),
  requireActorPermission: vi.fn(),
  requireActorSiteAccess: vi.fn(),
  validateActiveAccessSession: vi.fn(),
  verifyLiveStreamToken: vi.fn(),
}))

vi.mock("@/lib/auth", () => ({
  getSession,
  verifyLiveStreamToken,
}))

vi.mock("@/lib/auth/resource-access", () => ({
  getAuthenticatedActor,
  requireActorPermission,
  requireActorSiteAccess,
}))

vi.mock("@/lib/auth/session-lifecycle", () => ({
  validateActiveAccessSession,
}))

vi.mock("@/lib/db", () => ({
  queryOne,
}))

import { GET } from "@/app/api/cameras/[id]/live/[...mediaPath]/route"

describe("GET /api/cameras/[id]/live/[...mediaPath]", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.MEDIA_RELAY_URL = "http://media-relay.internal:8888"
    process.env.MEDIA_RELAY_CAMERA_ID = "camera-1"
    process.env.MEDIA_RELAY_PATH = "reolink-test"
    getSession.mockResolvedValue({
      userId: actor.userId,
      email: "admin@example.com",
      privilege: actor.role,
      sid: "session-1",
      tokenType: "access",
    })
    verifyLiveStreamToken.mockResolvedValue(null)
    validateActiveAccessSession.mockResolvedValue({
      ok: true,
      session: {
        userId: actor.userId,
        email: "admin@example.com",
        privilege: actor.role,
        sid: "session-1",
        tokenType: "access",
      },
    })
    getAuthenticatedActor.mockResolvedValue(actor)
    requireActorPermission.mockReturnValue(null)
    requireActorSiteAccess.mockReturnValue(null)
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response("#EXTM3U", {
          status: 200,
          headers: {
            "content-type": "application/vnd.apple.mpegurl",
            "cache-control": "no-cache",
          },
        }),
      ),
    )
  })

  it("proxies manifest requests for the configured relay camera", async () => {
    queryOne.mockResolvedValueOnce({
      id: "camera-1",
      site_id: "site-1",
    })

    const response = await GET(
      new NextRequest("http://localhost/api/cameras/camera-1/live/index.m3u8"),
      {
        params: Promise.resolve({ id: "camera-1", mediaPath: ["index.m3u8"] }),
      },
    )

    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toBe("application/vnd.apple.mpegurl")
    expect(fetch).toHaveBeenCalledWith(
      "http://media-relay.internal:8888/reolink-test/index.m3u8",
      expect.objectContaining({
        cache: "no-store",
      }),
    )
  })

  it("returns 503 for cameras that are not mapped to the relay proof path", async () => {
    queryOne.mockResolvedValueOnce({
      id: "camera-2",
      site_id: "site-1",
    })

    const response = await GET(
      new NextRequest("http://localhost/api/cameras/camera-2/live/index.m3u8"),
      {
        params: Promise.resolve({ id: "camera-2", mediaPath: ["index.m3u8"] }),
      },
    )

    expect(response.status).toBe(503)
    await expect(response.json()).resolves.toEqual({
      error: "Live stream relay is not configured for this camera.",
    })
    expect(fetch).not.toHaveBeenCalled()
  })
})
