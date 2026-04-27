const CAMERA_STREAM_URL_PATTERN = /^(https?|rtsp):\/\//i
const ALLOWED_CAMERA_STREAM_PROTOCOLS = new Set(["http:", "https:", "rtsp:"])

function normalizeCameraLinkInput(value: unknown): string {
  if (Array.isArray(value)) {
    const firstEntry = value
      .map((entry) => entry?.toString().trim())
      .find((entry): entry is string => Boolean(entry))

    return firstEntry ?? ""
  }

  return value?.toString().trim() ?? ""
}

export function normalizeCameraLinkValue(value: unknown): string {
  const normalized = normalizeCameraLinkInput(value)
  if (!normalized) {
    return ""
  }

  if (!CAMERA_STREAM_URL_PATTERN.test(normalized)) {
    throw new Error(
      "Stream URL must be blank or use a full URL such as https://camera.example/live.m3u8 or rtsp://camera.example/stream.",
    )
  }

  let parsedUrl: URL
  try {
    parsedUrl = new URL(normalized)
  } catch {
    throw new Error(
      "Stream URL must be blank or use a valid absolute URL such as https://camera.example/live.m3u8.",
    )
  }

  if (!ALLOWED_CAMERA_STREAM_PROTOCOLS.has(parsedUrl.protocol)) {
    throw new Error("Stream URL must begin with http://, https://, or rtsp://.")
  }

  if (!parsedUrl.hostname) {
    throw new Error("Stream URL must include a host name or IP address.")
  }

  return normalized
}
