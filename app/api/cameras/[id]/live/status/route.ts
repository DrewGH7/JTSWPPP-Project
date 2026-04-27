import { NextRequest, NextResponse } from "next/server"

import { notFound, serverError } from "@/lib/api"
import {
  getAuthenticatedActor,
  requireActorPermission,
  requireActorSiteAccess,
} from "@/lib/auth/resource-access"
import { queryOne } from "@/lib/db"
import {
  getMediaRelayMetricsUrl,
  getMediaRelayPath,
  isMediaRelayConfiguredForCamera,
} from "@/lib/media-relay"
import { requireAuth, type RouteContext } from "@/lib/require-auth"
import type { Camera } from "@/lib/types"

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

function parsePathState(metricsText: string, pathName: string): string | null {
  const escapedPathName = escapeRegExp(pathName)
  const metricPattern = new RegExp(
    `^paths\\{[^\\n]*name="${escapedPathName}"[^\\n]*state="([^"]+)"[^\\n]*\\}\\s+([0-9.]+)$`,
    "gm",
  )

  let match: RegExpExecArray | null = metricPattern.exec(metricsText)
  while (match) {
    const [, state, value] = match
    if (Number(value) > 0) {
      return state
    }
    match = metricPattern.exec(metricsText)
  }

  return null
}

function countActiveRtspSessions(metricsText: string, pathName: string): number {
  const escapedPathName = escapeRegExp(pathName)
  const metricPattern = new RegExp(
    `^rtsp_sessions\\{[^\\n]*path="${escapedPathName}"[^\\n]*\\}\\s+([0-9.]+)$`,
    "gm",
  )

  let match: RegExpExecArray | null = metricPattern.exec(metricsText)
  let total = 0

  while (match) {
    const [, value] = match
    total += Number(value)
    match = metricPattern.exec(metricsText)
  }

  return total
}

function hasActiveHlsMuxer(metricsText: string, pathName: string): boolean {
  const escapedPathName = escapeRegExp(pathName)
  const metricPattern = new RegExp(
    `^hls_muxers\\{[^\\n]*name="${escapedPathName}"[^\\n]*\\}\\s+([0-9.]+)$`,
    "gm",
  )

  let match: RegExpExecArray | null = metricPattern.exec(metricsText)
  while (match) {
    const [, value] = match
    if (Number(value) > 0) {
      return true
    }
    match = metricPattern.exec(metricsText)
  }

  return false
}

function buildUnavailableStatusPayload(pathName: string | null, reason: string) {
  return {
    data: {
      path: pathName,
      pathState: null,
      pathReady: null,
      publisherSessionCount: null,
      hlsMuxerActive: null,
      liveSessionActive: null,
      metricsAvailable: false,
      metricsError: reason,
    },
  }
}

export const GET = requireAuth<{ id: string }>(
  async (session, _req: NextRequest, { params }: RouteContext<{ id: string }>) => {
    try {
      const actor = await getAuthenticatedActor(session)
      const permissionError = requireActorPermission(actor, "view_cameras")
      if (permissionError) {
        return permissionError
      }

      const { id } = await params
      const camera = await queryOne<Camera>("SELECT * FROM cameras WHERE id = $1", [id])
      if (!camera) {
        return notFound("Camera not found")
      }

      const siteAccessError = requireActorSiteAccess(actor, camera.site_id)
      if (siteAccessError) {
        return siteAccessError
      }

      if (!isMediaRelayConfiguredForCamera(camera.id)) {
        return NextResponse.json(
          { error: "Live stream relay is not configured for this camera." },
          { status: 503 },
        )
      }

      const relayPath = getMediaRelayPath()
      const relayMetricsUrl = getMediaRelayMetricsUrl()
      if (!relayPath || !relayMetricsUrl) {
        return NextResponse.json(
          buildUnavailableStatusPayload(relayPath, "Live stream relay metrics are not configured."),
        )
      }

      let metricsResponse: Response
      try {
        metricsResponse = await fetch(`${relayMetricsUrl}/metrics`, {
          cache: "no-store",
        })
      } catch {
        return NextResponse.json(
          buildUnavailableStatusPayload(relayPath, "Live stream relay metrics are unavailable."),
        )
      }

      if (!metricsResponse.ok) {
        return NextResponse.json(
          buildUnavailableStatusPayload(relayPath, "Live stream relay metrics are unavailable."),
        )
      }

      const metricsText = await metricsResponse.text()
      const pathState = parsePathState(metricsText, relayPath)
      const publisherSessionCount = countActiveRtspSessions(metricsText, relayPath)
      const hlsMuxerActive = hasActiveHlsMuxer(metricsText, relayPath)
      const pathReady = pathState === "ready"
      const liveSessionActive = pathReady && publisherSessionCount > 0

      return NextResponse.json({
        data: {
          path: relayPath,
          pathState,
          pathReady,
          publisherSessionCount,
          hlsMuxerActive,
          liveSessionActive,
          metricsAvailable: true,
          metricsError: null,
        },
      })
    } catch (err) {
      return serverError(err)
    }
  },
)
