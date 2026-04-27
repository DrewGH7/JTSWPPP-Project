import type { CameraStreamProtocol } from "@/types"
import {
  buildAppLiveViewManifestUrl,
  buildAppLiveViewSessionUrl,
  buildAppLiveViewStatusUrl,
} from "@/lib/media-relay"

export type CameraLiveViewMode =
  | "none"
  | "invalid"
  | "relay_required"
  | "browser_playable"

const ABSOLUTE_STREAM_URL_PATTERN = /^(https?|rtsp):\/\//i
const HLS_PATH_PATTERN = /\.m3u8(?:$|[?#])/i

function normalizeStreamUrl(value?: string | null): string {
  return value?.trim() ?? ""
}

export function inferCameraStreamProtocol(
  streamUrl?: string | null,
  streamProtocol?: CameraStreamProtocol | null,
): CameraStreamProtocol | null {
  const normalizedStreamUrl = normalizeStreamUrl(streamUrl)

  if (streamProtocol) {
    return streamProtocol
  }

  if (!normalizedStreamUrl || !ABSOLUTE_STREAM_URL_PATTERN.test(normalizedStreamUrl)) {
    return null
  }

  try {
    const parsedStreamUrl = new URL(normalizedStreamUrl)
    if (parsedStreamUrl.protocol === "rtsp:") {
      return "rtsp"
    }

    if (HLS_PATH_PATTERN.test(normalizedStreamUrl)) {
      return "hls"
    }

    return parsedStreamUrl.protocol === "https:" ? "https" : "http"
  } catch {
    return null
  }
}

export function getCameraLiveViewMode(
  streamUrl?: string | null,
  streamProtocol?: CameraStreamProtocol | null,
): CameraLiveViewMode {
  const normalizedStreamUrl = normalizeStreamUrl(streamUrl)
  if (!normalizedStreamUrl) {
    return "none"
  }

  if (!ABSOLUTE_STREAM_URL_PATTERN.test(normalizedStreamUrl)) {
    return "invalid"
  }

  const resolvedProtocol = inferCameraStreamProtocol(normalizedStreamUrl, streamProtocol)
  if (!resolvedProtocol) {
    return "invalid"
  }

  if (resolvedProtocol === "rtsp") {
    return "relay_required"
  }

  return "browser_playable"
}

export function isHlsLiveView(
  streamUrl?: string | null,
  streamProtocol?: CameraStreamProtocol | null,
): boolean {
  const resolvedProtocol = inferCameraStreamProtocol(streamUrl, streamProtocol)
  return resolvedProtocol === "hls"
}

export function isBrowserPlayableLiveView(
  streamUrl?: string | null,
  streamProtocol?: CameraStreamProtocol | null,
): boolean {
  return getCameraLiveViewMode(streamUrl, streamProtocol) === "browser_playable"
}

export function resolveCameraPlaybackUrl({
  cameraId,
  streamUrl,
  streamProtocol: _streamProtocol,
  liveRelayEnabled,
}: {
  cameraId: string
  streamUrl?: string | null
  streamProtocol?: CameraStreamProtocol | null
  liveRelayEnabled?: boolean | null
}): string | undefined {
  if (liveRelayEnabled) {
    return buildAppLiveViewManifestUrl(cameraId)
  }

  const normalizedStreamUrl = normalizeStreamUrl(streamUrl)
  return normalizedStreamUrl || undefined
}

export function resolveCameraLiveSessionUrl({
  cameraId,
  liveRelayEnabled,
}: {
  cameraId: string
  liveRelayEnabled?: boolean | null
}): string | undefined {
  if (!liveRelayEnabled) {
    return undefined
  }

  return buildAppLiveViewSessionUrl(cameraId)
}

export function resolveCameraLiveStatusUrl({
  cameraId,
  liveRelayEnabled,
}: {
  cameraId: string
  liveRelayEnabled?: boolean | null
}): string | undefined {
  if (!liveRelayEnabled) {
    return undefined
  }

  return buildAppLiveViewStatusUrl(cameraId)
}
