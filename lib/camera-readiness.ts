import type { Camera } from "@/types"
import { getCameraLiveViewMode } from "@/lib/camera-live-view"

export type CameraReadinessTone = "success" | "warning" | "muted" | "destructive"

export interface CameraReadinessBadge {
  label: string
  tone: CameraReadinessTone
}

export interface CameraOperationalReadiness {
  snapshot: CameraReadinessBadge
  liveView: CameraReadinessBadge
  control: CameraReadinessBadge
  detail: string
}

function hasConfiguredSnapshotRouting(camera: Pick<Camera, "supportsSnapshot" | "providerType" | "networkHost">) {
  return (
    camera.supportsSnapshot !== false &&
    camera.providerType === "reolink" &&
    Boolean(camera.networkHost?.trim())
  )
}

export function getReadinessBadgeClass(tone: CameraReadinessTone): string {
  if (tone === "success") {
    return "bg-success/10 text-success"
  }
  if (tone === "warning") {
    return "bg-warning/10 text-warning"
  }
  if (tone === "destructive") {
    return "bg-destructive/10 text-destructive"
  }
  return "bg-muted text-muted-foreground"
}

export function getCameraOperationalReadiness(
  camera: Pick<
    Camera,
    | "status"
    | "providerType"
    | "networkHost"
    | "supportsSnapshot"
    | "supportsPtz"
    | "lastSnapshotAt"
    | "lastSnapshotStatus"
    | "streamUrl"
    | "streamProtocol"
    | "liveRelayEnabled"
  >,
): CameraOperationalReadiness {
  const isSnapshotVerified =
    camera.lastSnapshotStatus === "captured" && Boolean(camera.lastSnapshotAt)
  const snapshotRoutingConfigured = hasConfiguredSnapshotRouting(camera)
  const liveViewMode = getCameraLiveViewMode(camera.streamUrl, camera.streamProtocol)

  const snapshot: CameraReadinessBadge = isSnapshotVerified
    ? { label: "Snapshot verified", tone: "success" }
    : camera.lastSnapshotStatus === "failed"
      ? { label: "Capture failed", tone: "destructive" }
      : camera.supportsSnapshot === false
        ? { label: "Display only", tone: "muted" }
        : snapshotRoutingConfigured
          ? { label: "Ready for first capture", tone: "warning" }
          : { label: "Missing snapshot config", tone: "warning" }

  const liveView: CameraReadinessBadge =
    liveViewMode === "invalid"
      ? { label: "Stream needs cleanup", tone: "destructive" }
      : camera.liveRelayEnabled
        ? { label: "Relay configured", tone: "warning" }
      : liveViewMode === "relay_required"
        ? { label: "Relay required", tone: "warning" }
        : liveViewMode === "browser_playable"
          ? { label: "Live view configured", tone: "success" }
          : { label: "Snapshot-first", tone: "muted" }

  const control: CameraReadinessBadge =
    camera.supportsPtz
      ? { label: "PTZ enabled", tone: "warning" }
      : { label: "PTZ disabled", tone: "muted" }

  let detail = "This camera is using the current snapshot-first MVP path."
  if (camera.status === "maintenance") {
    detail = "Marked maintenance in inventory. Treat capture and live view as out of service until it is returned to active use."
  } else if (camera.status === "offline") {
    detail = "Marked offline in inventory. Capture and live view should be treated as unavailable until the device is restored."
  } else if (isSnapshotVerified) {
    detail = "A saved snapshot has already been captured successfully for this camera."
  } else if (camera.lastSnapshotStatus === "failed") {
    detail = "The last snapshot attempt failed. Review connectivity, credentials, or worker configuration."
  } else if (snapshotRoutingConfigured) {
    detail = "Snapshot routing is configured, but this camera still needs an initial successful capture to be treated as verified."
  } else if (camera.supportsSnapshot === false) {
    detail = "This camera is intentionally configured as display-only and is not expected to feed the snapshot pipeline."
  } else if (liveViewMode === "invalid") {
    detail = "The stored stream URL is not a valid absolute media URL. Clear it or replace it with a real browser-playable endpoint."
  } else if (camera.liveRelayEnabled) {
    detail = "This camera is mapped to the current relay-backed live-view proof path while snapshots remain the evidence source of truth."
  } else if (liveViewMode === "relay_required") {
    detail = "An RTSP source is configured, but browser live view still requires a relay-backed HLS delivery path."
  } else {
    detail = "Snapshot capture is not fully configured yet. Host, provider, and capture capability must be in place before verification."
  }

  return {
    snapshot,
    liveView,
    control,
    detail,
  }
}
