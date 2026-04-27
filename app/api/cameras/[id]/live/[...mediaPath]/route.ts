import { NextRequest, NextResponse } from "next/server"

import { notFound, serverError } from "@/lib/api"
import { getSession, verifyLiveStreamToken } from "@/lib/auth"
import {
  getAuthenticatedActor,
  requireActorPermission,
  requireActorSiteAccess,
} from "@/lib/auth/resource-access"
import { validateActiveAccessSession } from "@/lib/auth/session-lifecycle"
import { buildMediaRelayUpstreamUrl, isMediaRelayConfiguredForCamera } from "@/lib/media-relay"
import { queryOne } from "@/lib/db"
import type { RouteContext } from "@/lib/require-auth"
import type { Camera, SessionPayload } from "@/lib/types"

const TRANSIENT_PLAYLIST_RETRY_STATUSES = new Set([404, 502, 503, 504])
const TRANSIENT_PLAYLIST_RETRY_ATTEMPTS = 4
const TRANSIENT_PLAYLIST_RETRY_DELAY_MS = 750

function buildUpstreamHeaders(req: NextRequest): Headers {
  const headers = new Headers()
  const forwardedHeaderNames = ["accept", "if-none-match", "if-modified-since", "range"]

  for (const headerName of forwardedHeaderNames) {
    const headerValue = req.headers.get(headerName)
    if (headerValue) {
      headers.set(headerName, headerValue)
    }
  }

  return headers
}

function buildClientResponseHeaders(upstreamResponse: Response): Headers {
  const headers = new Headers()
  const forwardedHeaderNames = [
    "content-type",
    "content-length",
    "cache-control",
    "etag",
    "last-modified",
    "accept-ranges",
  ]

  for (const headerName of forwardedHeaderNames) {
    const headerValue = upstreamResponse.headers.get(headerName)
    if (headerValue) {
      headers.set(headerName, headerValue)
    }
  }

  if (!headers.has("cache-control")) {
    headers.set("cache-control", "private, no-store")
  }

  return headers
}

function isPlaylistRequest(mediaPathSegments: string[]): boolean {
  const lastSegment = mediaPathSegments.at(-1)?.toLowerCase() ?? ""
  return lastSegment.endsWith(".m3u8")
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

async function fetchUpstreamWithTransientPlaylistRetry({
  upstreamUrl,
  headers,
  isPlaylist,
}: {
  upstreamUrl: string
  headers: Headers
  isPlaylist: boolean
}): Promise<Response> {
  let lastError: unknown = null

  for (let attempt = 0; attempt < TRANSIENT_PLAYLIST_RETRY_ATTEMPTS; attempt += 1) {
    try {
      const upstreamResponse = await fetch(upstreamUrl, {
        headers,
        cache: "no-store",
      })

      if (
        !isPlaylist ||
        upstreamResponse.ok ||
        !TRANSIENT_PLAYLIST_RETRY_STATUSES.has(upstreamResponse.status) ||
        attempt === TRANSIENT_PLAYLIST_RETRY_ATTEMPTS - 1
      ) {
        return upstreamResponse
      }
    } catch (error) {
      lastError = error
      if (!isPlaylist || attempt === TRANSIENT_PLAYLIST_RETRY_ATTEMPTS - 1) {
        throw error
      }
    }

    await delay(TRANSIENT_PLAYLIST_RETRY_DELAY_MS)
  }

  if (lastError) {
    throw lastError
  }

  return new Response(null, { status: 504 })
}

async function authenticateLiveStreamRequest(
  req: NextRequest,
  camera: Camera,
): Promise<NextResponse | null> {
  const session = await getSession()
  if (session) {
    const activeSession = await validateActiveAccessSession(session)
    if (activeSession.ok) {
      const actor = await getAuthenticatedActor(activeSession.session)
      const permissionError = requireActorPermission(actor, "view_cameras")
      if (permissionError) {
        return permissionError
      }

      const siteAccessError = requireActorSiteAccess(actor, camera.site_id)
      if (siteAccessError) {
        return siteAccessError
      }

      return null
    }
  }

  const liveStreamToken = req.cookies.get("live_stream_token")?.value
  if (!liveStreamToken) {
    return NextResponse.json({ error: "Unauthenticated" }, { status: 401 })
  }

  const liveStreamPayload = await verifyLiveStreamToken(liveStreamToken)
  if (!liveStreamPayload) {
    return NextResponse.json({ error: "Unauthenticated" }, { status: 401 })
  }

  if (liveStreamPayload.cameraId !== camera.id || liveStreamPayload.siteId !== camera.site_id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const streamSession: SessionPayload = {
    userId: liveStreamPayload.userId,
    email: "",
    privilege: "",
    sid: liveStreamPayload.sid,
    tokenType: "access",
  }

  const activeSession = await validateActiveAccessSession(streamSession)
  if (!activeSession.ok) {
    return NextResponse.json({ error: "Unauthenticated" }, { status: 401 })
  }

  return null
}

export async function GET(
  req: NextRequest,
  { params }: RouteContext<{ id: string; mediaPath: string[] }>,
): Promise<NextResponse> {
  try {
    const { id, mediaPath } = await params
    const camera = await queryOne<Camera>("SELECT * FROM cameras WHERE id = $1", [id])
    if (!camera) {
      return notFound("Camera not found")
    }

    const authError = await authenticateLiveStreamRequest(req, camera)
    if (authError) {
      return authError
    }

    if (!isMediaRelayConfiguredForCamera(camera.id)) {
      return NextResponse.json(
        { error: "Live stream relay is not configured for this camera." },
        { status: 503 },
      )
    }

    const mediaPathSegments = mediaPath?.filter(Boolean) ?? []
    if (mediaPathSegments.length === 0) {
      return NextResponse.json({ error: "Live stream path is required." }, { status: 400 })
    }

    const upstreamUrl = buildMediaRelayUpstreamUrl(camera.id, mediaPathSegments, req.nextUrl.search)
    if (!upstreamUrl) {
      return NextResponse.json(
        { error: "Live stream relay is not configured for this camera." },
        { status: 503 },
      )
    }

    const upstreamResponse = await fetchUpstreamWithTransientPlaylistRetry({
      upstreamUrl,
      headers: buildUpstreamHeaders(req),
      isPlaylist: isPlaylistRequest(mediaPathSegments),
    })

    return new NextResponse(upstreamResponse.body, {
      status: upstreamResponse.status,
      headers: buildClientResponseHeaders(upstreamResponse),
    })
  } catch (err) {
    return serverError(err)
  }
}
