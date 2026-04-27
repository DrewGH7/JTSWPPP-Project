import { describe, expect, it } from "vitest"

import {
  getCameraLiveViewMode,
  inferCameraStreamProtocol,
  isBrowserPlayableLiveView,
  isHlsLiveView,
  resolveCameraLiveStatusUrl,
  resolveCameraPlaybackUrl,
} from "@/lib/camera-live-view"

describe("camera live view helpers", () => {
  it("treats blank values as no live view", () => {
    expect(getCameraLiveViewMode("")).toBe("none")
    expect(inferCameraStreamProtocol("")).toBeNull()
  })

  it("marks malformed urls as invalid", () => {
    expect(getCameraLiveViewMode("camera.local/live")).toBe("invalid")
  })

  it("infers hls playback from a manifest url", () => {
    expect(inferCameraStreamProtocol("https://relay.example/live/index.m3u8")).toBe("hls")
    expect(isHlsLiveView("https://relay.example/live/index.m3u8")).toBe(true)
    expect(isBrowserPlayableLiveView("https://relay.example/live/index.m3u8")).toBe(true)
  })

  it("treats rtsp sources as relay-required instead of browser-playable", () => {
    expect(inferCameraStreamProtocol("rtsp://camera.example/stream")).toBe("rtsp")
    expect(getCameraLiveViewMode("rtsp://camera.example/stream")).toBe("relay_required")
    expect(isBrowserPlayableLiveView("rtsp://camera.example/stream")).toBe(false)
  })

  it("honors an explicit hls protocol even when the url path is app-controlled", () => {
    expect(getCameraLiveViewMode("https://app.example/api/cameras/cam-1/live", "hls")).toBe(
      "browser_playable",
    )
    expect(isHlsLiveView("https://app.example/api/cameras/cam-1/live", "hls")).toBe(true)
  })

  it("prefers the app-controlled live route when relay is enabled", () => {
    expect(
      resolveCameraPlaybackUrl({
        cameraId: "cam-1",
        streamUrl: "",
        streamProtocol: null,
        liveRelayEnabled: true,
      }),
    ).toBe("/api/cameras/cam-1/live/index.m3u8")
  })

  it("builds the app-controlled live status route when relay is enabled", () => {
    expect(
      resolveCameraLiveStatusUrl({
        cameraId: "cam-1",
        liveRelayEnabled: true,
      }),
    ).toBe("/api/cameras/cam-1/live/status")
  })
})
