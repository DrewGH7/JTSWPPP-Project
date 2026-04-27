function normalizeEnvValue(value: string | undefined): string | null {
  const normalized = value?.trim()
  return normalized ? normalized : null
}

export function getMediaRelayInternalUrl(): string | null {
  return normalizeEnvValue(process.env.MEDIA_RELAY_URL)
}

export function getMediaRelayCameraId(): string | null {
  return normalizeEnvValue(process.env.MEDIA_RELAY_CAMERA_ID)
}

export function getMediaRelayPath(): string | null {
  return normalizeEnvValue(process.env.MEDIA_RELAY_PATH)
}

export function isMediaRelayEnabled(): boolean {
  return Boolean(getMediaRelayInternalUrl() && getMediaRelayCameraId() && getMediaRelayPath())
}

export function isMediaRelayConfiguredForCamera(cameraId?: string | null): boolean {
  if (!cameraId) {
    return false
  }

  return isMediaRelayEnabled() && getMediaRelayCameraId() === cameraId
}

export function buildAppLiveViewManifestUrl(cameraId: string): string {
  return `/api/cameras/${encodeURIComponent(cameraId)}/live/index.m3u8`
}

export function buildAppLiveViewSessionUrl(cameraId: string): string {
  return `/api/cameras/${encodeURIComponent(cameraId)}/live/session`
}

export function buildAppLiveViewStatusUrl(cameraId: string): string {
  return `/api/cameras/${encodeURIComponent(cameraId)}/live/status`
}

export function getMediaRelayMetricsUrl(): string | null {
  const explicitMetricsUrl = normalizeEnvValue(process.env.MEDIA_RELAY_METRICS_URL)
  if (explicitMetricsUrl) {
    return explicitMetricsUrl.replace(/\/$/, "")
  }

  const relayBaseUrl = getMediaRelayInternalUrl()
  if (!relayBaseUrl) {
    return null
  }

  try {
    const parsedRelayUrl = new URL(relayBaseUrl)
    parsedRelayUrl.port = normalizeEnvValue(process.env.MEDIA_RELAY_METRICS_PORT) ?? "9998"
    return parsedRelayUrl.origin
  } catch {
    return null
  }
}

export function buildMediaRelayUpstreamUrl(
  cameraId: string,
  mediaPathSegments: string[],
  search: string,
): string | null {
  if (!isMediaRelayConfiguredForCamera(cameraId)) {
    return null
  }

  const relayBaseUrl = getMediaRelayInternalUrl()
  const relayPath = getMediaRelayPath()
  if (!relayBaseUrl || !relayPath) {
    return null
  }

  const normalizedRelayBaseUrl = relayBaseUrl.replace(/\/$/, "")
  const normalizedPath = mediaPathSegments
    .map((segment) => segment.trim())
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join("/")

  const relayUrl = `${normalizedRelayBaseUrl}/${encodeURIComponent(relayPath)}${
    normalizedPath ? `/${normalizedPath}` : ""
  }`

  return search ? `${relayUrl}${search}` : relayUrl
}
