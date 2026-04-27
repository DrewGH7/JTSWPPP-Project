"use client"

import { useState, useRef, useEffect, useCallback } from "react"
import Hls from "hls.js"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  CAMERA_PTZ_ACTION_LABELS,
  type CameraPtzAction,
} from "@/lib/camera-ptz"
import { isHlsLiveView } from "@/lib/camera-live-view"
import { fetchWithSessionRefresh } from "@/lib/auth/client-session-refresh"
import type { CameraStreamProtocol } from "@/types"
import {
  Maximize2,
  Minimize2,
  MoveUp,
  MoveDown,
  MoveLeft,
  MoveRight,
  ZoomIn,
  ZoomOut,
  Loader2,
  Camera,
} from "lucide-react"
import { cn } from "@/lib/utils"

interface VideoPlayerProps {
  cameraName?: string
  streamUrl?: string
  streamProtocol?: CameraStreamProtocol
  liveSessionUrl?: string
  liveStatusUrl?: string
  forceSnapshotView?: boolean
  savedSnapshotUrl?: string
  savedSnapshotCapturedAt?: string
  statusMessage?: string
  ptzEnabled?: boolean
  ptzBusy?: boolean
  onPtzAction?: (action: CameraPtzAction) => void | Promise<void>
  snapshotEnabled?: boolean
  snapshotBusy?: boolean
  onCaptureSnapshot?: () => void | Promise<void>
  onDisplayModeChange?: (mode: "live" | "snapshot") => void
  className?: string
}

const STREAM_PLAYBACK_FALLBACK_TIMEOUT_MS = 4000
const HLS_NETWORK_RECOVERY_MAX_ATTEMPTS = 4
const HLS_NETWORK_RECOVERY_DELAY_MS = 3000
const HLS_FULL_RESTART_MAX_ATTEMPTS = 3
const HLS_FULL_RESTART_DELAY_MS = 2000
const HLS_STALL_WATCHDOG_INTERVAL_MS = 2000
const HLS_STALL_THRESHOLD_MS = 6000
const LIVE_STATUS_POLL_INTERVAL_MS = 5000
const LIVE_STATUS_OFFLINE_MAX_DETECTIONS = 3

function formatSavedSnapshotTimestamp(value?: string): string {
  if (!value) {
    return "Saved snapshot"
  }

  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    return `Saved snapshot | ${value}`
  }

  return `Saved snapshot | ${parsed.toLocaleString()}`
}

function canPlayHlsNatively(videoElement: HTMLVideoElement): boolean {
  return (
    videoElement.canPlayType("application/vnd.apple.mpegurl") !== "" ||
    videoElement.canPlayType("application/x-mpegURL") !== ""
  )
}

export function useStreamPlaybackFallback(streamUrl?: string, savedSnapshotUrl?: string) {
  const [streamState, setStreamState] = useState<"pending" | "ready" | "failed">(
    streamUrl ? "pending" : "failed",
  )
  const fallbackTimeoutRef = useRef<number | null>(null)

  useEffect(() => {
    let effectActive = true

    const clearFallbackTimer = () => {
      if (fallbackTimeoutRef.current !== null) {
        window.clearTimeout(fallbackTimeoutRef.current)
        fallbackTimeoutRef.current = null
      }
    }

    clearFallbackTimer()

    if (!streamUrl) {
      const updateId = window.setTimeout(() => {
        if (effectActive) {
          setStreamState("failed")
        }
      }, 0)

      return () => {
        effectActive = false
        window.clearTimeout(updateId)
        clearFallbackTimer()
      }
    }

    queueMicrotask(() => {
      if (effectActive) {
        setStreamState("pending")
      }
    })

    if (savedSnapshotUrl) {
      fallbackTimeoutRef.current = window.setTimeout(() => {
        setStreamState((currentState) => (currentState === "ready" ? currentState : "failed"))
      }, STREAM_PLAYBACK_FALLBACK_TIMEOUT_MS)
    }

    return () => {
      effectActive = false
      clearFallbackTimer()
    }
  }, [savedSnapshotUrl, streamUrl])

  const markStreamReady = useCallback(() => {
    if (fallbackTimeoutRef.current !== null) {
      window.clearTimeout(fallbackTimeoutRef.current)
      fallbackTimeoutRef.current = null
    }

    setStreamState("ready")
  }, [])

  const markStreamFailed = useCallback(() => {
    if (fallbackTimeoutRef.current !== null) {
      window.clearTimeout(fallbackTimeoutRef.current)
      fallbackTimeoutRef.current = null
    }

    if (savedSnapshotUrl) {
      setStreamState("failed")
    }
  }, [savedSnapshotUrl])

  const shouldUseLiveView = Boolean(streamUrl) && (!savedSnapshotUrl || streamState !== "failed")
  const shouldUseSavedSnapshot =
    Boolean(savedSnapshotUrl) && (!streamUrl || streamState === "failed")

  return {
    shouldUseLiveView,
    shouldUseSavedSnapshot,
    markStreamReady,
    markStreamFailed,
  }
}

export function VideoPlayer({
  cameraName = "Live Camera Feed",
  streamUrl,
  streamProtocol,
  liveSessionUrl,
  liveStatusUrl,
  forceSnapshotView = false,
  savedSnapshotUrl,
  savedSnapshotCapturedAt,
  statusMessage,
  ptzEnabled = false,
  ptzBusy = false,
  onPtzAction,
  snapshotEnabled = false,
  snapshotBusy = false,
  onCaptureSnapshot,
  onDisplayModeChange,
  className,
}: VideoPlayerProps) {
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [playbackInstanceNonce, setPlaybackInstanceNonce] = useState(0)
  const videoRef = useRef<HTMLVideoElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const hlsNetworkRecoveryAttemptsRef = useRef(0)
  const hlsRecoveryTimerRef = useRef<number | null>(null)
  const hlsFullRestartAttemptsRef = useRef(0)
  const hlsFullRestartTimerRef = useRef<number | null>(null)
  const stallWatchdogTimerRef = useRef<number | null>(null)
  const liveStatusPollTimerRef = useRef<number | null>(null)
  const liveStatusOfflineDetectionsRef = useRef(0)
  const lastObservedPlaybackTimeRef = useRef<number | null>(null)
  const lastObservedPlaybackWallClockRef = useRef<number | null>(null)
  const shouldUseHlsPlayback = isHlsLiveView(streamUrl, streamProtocol)
  const { shouldUseLiveView, shouldUseSavedSnapshot, markStreamReady, markStreamFailed } =
    useStreamPlaybackFallback(streamUrl, savedSnapshotUrl)
  const resolvedUseLiveView = forceSnapshotView ? false : shouldUseLiveView
  const resolvedUseSavedSnapshot = forceSnapshotView
    ? Boolean(savedSnapshotUrl)
    : shouldUseSavedSnapshot

  useEffect(() => {
    if (!onDisplayModeChange) {
      return
    }

    if (resolvedUseSavedSnapshot) {
      onDisplayModeChange("snapshot")
      return
    }

    if (resolvedUseLiveView) {
      onDisplayModeChange("live")
    }
  }, [onDisplayModeChange, resolvedUseLiveView, resolvedUseSavedSnapshot])

  const toggleFullscreen = () => {
    if (!containerRef.current) return

    if (!isFullscreen) {
      if (containerRef.current.requestFullscreen) {
        containerRef.current.requestFullscreen()
      }
    } else if (document.exitFullscreen) {
      document.exitFullscreen()
    }
  }

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement)
    }

    document.addEventListener("fullscreenchange", handleFullscreenChange)
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange)
  }, [])

  useEffect(() => {
    const videoElement = videoRef.current
    if (!videoElement || !resolvedUseLiveView || !streamUrl) {
      return
    }

    let isActive = true
    let hls: Hls | null = null

    const clearRecoveryTimer = () => {
      if (hlsRecoveryTimerRef.current !== null) {
        window.clearTimeout(hlsRecoveryTimerRef.current)
        hlsRecoveryTimerRef.current = null
      }
    }

    const clearFullRestartTimer = () => {
      if (hlsFullRestartTimerRef.current !== null) {
        window.clearTimeout(hlsFullRestartTimerRef.current)
        hlsFullRestartTimerRef.current = null
      }
    }

    const clearStallWatchdog = () => {
      if (stallWatchdogTimerRef.current !== null) {
        window.clearInterval(stallWatchdogTimerRef.current)
        stallWatchdogTimerRef.current = null
      }
      lastObservedPlaybackTimeRef.current = null
      lastObservedPlaybackWallClockRef.current = null
    }

    const clearLiveStatusPoll = () => {
      if (liveStatusPollTimerRef.current !== null) {
        window.clearTimeout(liveStatusPollTimerRef.current)
        liveStatusPollTimerRef.current = null
      }
      liveStatusOfflineDetectionsRef.current = 0
    }

    const queueFullPlaybackRestart = () => {
      if (hlsFullRestartTimerRef.current !== null) {
        return
      }

      if (hlsFullRestartAttemptsRef.current >= HLS_FULL_RESTART_MAX_ATTEMPTS) {
        hls?.destroy()
        markStreamFailed()
        return
      }

      hlsFullRestartAttemptsRef.current += 1
      clearRecoveryTimer()
      clearStallWatchdog()
      hls?.destroy()
      videoElement.pause()
      videoElement.removeAttribute("src")
      videoElement.load()
      hlsFullRestartTimerRef.current = window.setTimeout(() => {
        if (!isActive) {
          return
        }

        setPlaybackInstanceNonce((currentValue) => currentValue + 1)
      }, HLS_FULL_RESTART_DELAY_MS)
    }

    const resetFullRestartBudget = () => {
      hlsFullRestartAttemptsRef.current = 0
    }

    const resetLiveStatusBudget = () => {
      liveStatusOfflineDetectionsRef.current = 0
    }

    const startStallWatchdog = () => {
      clearStallWatchdog()
      stallWatchdogTimerRef.current = window.setInterval(() => {
        if (!isActive || !shouldUseHlsPlayback) {
          return
        }

        if (videoElement.paused || videoElement.ended || videoElement.readyState < 2) {
          lastObservedPlaybackTimeRef.current = null
          lastObservedPlaybackWallClockRef.current = null
          return
        }

        const currentPlaybackTime = videoElement.currentTime
        const now = Date.now()

        if (
          lastObservedPlaybackTimeRef.current === null ||
          Math.abs(currentPlaybackTime - lastObservedPlaybackTimeRef.current) > 0.2
        ) {
          lastObservedPlaybackTimeRef.current = currentPlaybackTime
          lastObservedPlaybackWallClockRef.current = now
          return
        }

        if (
          lastObservedPlaybackWallClockRef.current !== null &&
          now - lastObservedPlaybackWallClockRef.current >= HLS_STALL_THRESHOLD_MS
        ) {
          queueFullPlaybackRestart()
        }
      }, HLS_STALL_WATCHDOG_INTERVAL_MS)
    }

    const scheduleLiveStatusPoll = () => {
      if (!liveStatusUrl || !shouldUseHlsPlayback) {
        return
      }

      if (liveStatusPollTimerRef.current !== null) {
        window.clearTimeout(liveStatusPollTimerRef.current)
      }

      liveStatusPollTimerRef.current = window.setTimeout(() => {
        void pollLiveStatus()
      }, LIVE_STATUS_POLL_INTERVAL_MS)
    }

    const pollLiveStatus = async () => {
      if (!isActive || !liveStatusUrl || !shouldUseHlsPlayback) {
        return
      }

      let shouldScheduleNextPoll = true

      try {
        const response = await fetchWithSessionRefresh(liveStatusUrl, {
          method: "GET",
          cache: "no-store",
          credentials: "same-origin",
        })

        if (!response.ok) {
          return
        }

        const payload = (await response.json().catch(() => null)) as
          | {
              data?: {
                liveSessionActive?: boolean | null
                metricsAvailable?: boolean
              }
            }
          | null

        if (payload?.data?.metricsAvailable === false) {
          return
        }

        if (payload?.data?.liveSessionActive === true) {
          resetLiveStatusBudget()
          return
        }

        if (payload?.data?.liveSessionActive !== false) {
          return
        }

        liveStatusOfflineDetectionsRef.current += 1

        if (liveStatusOfflineDetectionsRef.current >= LIVE_STATUS_OFFLINE_MAX_DETECTIONS) {
          shouldScheduleNextPoll = false
          hls?.destroy()
          markStreamFailed()
          return
        }

        queueFullPlaybackRestart()
      } catch {
        return
      } finally {
        if (isActive && shouldScheduleNextPoll) {
          scheduleLiveStatusPoll()
        }
      }
    }

    const startPlayback = async () => {
      if (shouldUseHlsPlayback && liveSessionUrl) {
        const response = await fetchWithSessionRefresh(liveSessionUrl, {
          method: "POST",
          cache: "no-store",
          credentials: "same-origin",
        })

        if (!response.ok) {
          if (isActive) {
            markStreamFailed()
          }
          return
        }
      }

      if (!isActive) {
        return
      }

      if (!shouldUseHlsPlayback) {
        if (videoElement.src !== streamUrl) {
          videoElement.src = streamUrl
        }
        return
      }

      if (canPlayHlsNatively(videoElement)) {
        videoElement.src = streamUrl
        return
      }

      if (!Hls.isSupported()) {
        markStreamFailed()
        return
      }

      hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        liveSyncDurationCount: 2,
        liveMaxLatencyDurationCount: 4,
        maxLiveSyncPlaybackRate: 1.25,
        maxBufferLength: 8,
        backBufferLength: 0,
        xhrSetup: (xhr) => {
          xhr.withCredentials = true
        },
        fetchSetup: (context, init) =>
          new Request(context.url, {
            ...init,
            credentials: "include",
          }),
      })

      hls.attachMedia(videoElement)
      hls.on(Hls.Events.MEDIA_ATTACHED, () => {
        hls?.loadSource(streamUrl)
      })
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        hlsNetworkRecoveryAttemptsRef.current = 0
        resetFullRestartBudget()
        resetLiveStatusBudget()
        startStallWatchdog()
        scheduleLiveStatusPoll()
        void videoElement.play().catch(() => {
          // Native autoplay policy differences should still allow the existing
          // loaded-data events to settle the ready state when playback continues.
        })
      })
      hls.on(Hls.Events.LEVEL_LOADED, () => {
        hlsNetworkRecoveryAttemptsRef.current = 0
        resetFullRestartBudget()
        resetLiveStatusBudget()
      })
      hls.on(Hls.Events.FRAG_LOADED, () => {
        hlsNetworkRecoveryAttemptsRef.current = 0
        resetFullRestartBudget()
        resetLiveStatusBudget()
      })
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) {
          return
        }

        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          if (hlsNetworkRecoveryAttemptsRef.current < HLS_NETWORK_RECOVERY_MAX_ATTEMPTS) {
            hlsNetworkRecoveryAttemptsRef.current += 1
            clearRecoveryTimer()
            hlsRecoveryTimerRef.current = window.setTimeout(() => {
              if (!isActive) {
                return
              }

              hls?.startLoad(-1)
            }, HLS_NETWORK_RECOVERY_DELAY_MS)
            return
          }

          queueFullPlaybackRestart()
          return
        }

        if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls?.recoverMediaError()
          return
        }

        queueFullPlaybackRestart()
      })
    }

    void startPlayback().catch(() => {
      if (isActive) {
        markStreamFailed()
      }
    })

    return () => {
      isActive = false
      clearRecoveryTimer()
      clearFullRestartTimer()
      clearStallWatchdog()
      clearLiveStatusPoll()
      hls?.destroy()
      videoElement.pause()
      videoElement.removeAttribute("src")
      videoElement.load()
    }
  }, [
    liveSessionUrl,
    liveStatusUrl,
    markStreamFailed,
    playbackInstanceNonce,
    resolvedUseLiveView,
    shouldUseHlsPlayback,
    streamUrl,
  ])

  const handleVideoElementError = useCallback(() => {
    if (shouldUseHlsPlayback) {
      return
    }

    markStreamFailed()
  }, [markStreamFailed, shouldUseHlsPlayback])

  const handlePTZAction = (action: CameraPtzAction) => {
    if (onPtzAction) {
      void onPtzAction(action)
      return
    }

    console.log(`PTZ Action: ${action}`)
  }

  const canSendPtzCommands = ptzEnabled && !ptzBusy
  const canCaptureSnapshot = snapshotEnabled && !snapshotBusy
  const controlsStatusText = snapshotBusy
    ? "Capturing a new snapshot..."
    : ptzBusy
      ? "Sending PTZ command..."
      : ptzEnabled
        ? "PTZ control enabled for this camera"
        : snapshotEnabled
          ? "Manual snapshot capture is available for this camera"
          : "PTZ and snapshot controls are unavailable for this camera or your current access level"

  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <Card
        ref={containerRef}
        className="relative aspect-[16/9] min-h-[300px] overflow-hidden bg-black p-0 sm:min-h-[360px] lg:min-h-[460px]"
      >
        <div className="relative h-full w-full bg-black">
          {resolvedUseLiveView ? (
            <video
              ref={videoRef}
              src={shouldUseHlsPlayback ? undefined : streamUrl}
              autoPlay
              muted
              loop
              playsInline
              onCanPlay={markStreamReady}
              onLoadedData={markStreamReady}
              onPlaying={markStreamReady}
              onError={handleVideoElementError}
              className="h-full w-full object-contain"
            />
          ) : resolvedUseSavedSnapshot ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={savedSnapshotUrl}
              alt={`${cameraName} saved snapshot`}
              className="h-full w-full object-contain"
            />
          ) : (
            <div className="relative h-full w-full">
              <Image
                src="/images/SWPPP BMP.jpeg"
                alt="Live construction site camera feed"
                fill
                className="object-cover"
                priority
              />
            </div>
          )}

          {resolvedUseLiveView ? (
            <div className="absolute left-4 top-4 z-10 flex items-center gap-2 rounded-full bg-red-600 px-3 py-1.5 text-xs font-medium text-white shadow-lg">
              <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
              LIVE
            </div>
          ) : resolvedUseSavedSnapshot ? (
            <div className="absolute left-4 top-4 z-10 rounded-full bg-amber-500/90 px-3 py-1.5 text-xs font-medium text-black shadow-lg">
              SAVED SNAPSHOT
            </div>
          ) : null}

          <div className="absolute bottom-4 left-4 z-10 rounded-lg bg-black/60 px-3 py-1.5 text-sm font-medium text-white backdrop-blur-sm">
            {cameraName}
          </div>

          {resolvedUseSavedSnapshot && (
            <div className="absolute bottom-4 right-4 z-10 rounded-lg bg-black/60 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm">
              {formatSavedSnapshotTimestamp(savedSnapshotCapturedAt)}
            </div>
          )}

          <Button
            variant="ghost"
            size="icon"
            onClick={toggleFullscreen}
            className="absolute right-4 top-4 z-10 bg-black/60 text-white hover:bg-black/80 backdrop-blur-sm"
          >
            {isFullscreen ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
          </Button>
        </div>
      </Card>

      <Card className="p-3 sm:p-4">
        <div className="space-y-3">
          <div
            aria-live="polite"
            className={cn(
              "min-h-5 truncate text-center text-xs font-medium transition-opacity sm:text-left",
              statusMessage ? "opacity-100 text-foreground" : "opacity-0"
            )}
            title={statusMessage || undefined}
          >
            {statusMessage || "Camera control status"}
          </div>
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div className="w-full text-center text-xs font-medium text-muted-foreground lg:max-w-40 lg:text-left">
              {controlsStatusText}
            </div>

            <div className="flex flex-col items-center gap-4 md:flex-row md:items-start xl:flex-1 xl:justify-center">
              <div className="relative h-24 w-24 rounded-[1.5rem] border border-border/70 bg-gradient-to-b from-background to-muted/50 shadow-sm sm:h-28 sm:w-28">
                <div className="absolute inset-[9px] rounded-full border border-border/60 bg-background/70 shadow-inner" />
                <div className="pointer-events-none absolute inset-[34px] rounded-full border border-border/70 bg-muted/30 shadow-inner" />
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => handlePTZAction("tilt_up")}
                  className="absolute left-1/2 top-1 h-7 w-7 -translate-x-1/2 rounded-full border-border/70 bg-background/95 shadow-sm sm:h-8 sm:w-8"
                  disabled={!canSendPtzCommands}
                  title={CAMERA_PTZ_ACTION_LABELS.tilt_up}
                  aria-label={CAMERA_PTZ_ACTION_LABELS.tilt_up}
                >
                  <MoveUp className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => handlePTZAction("pan_left")}
                  className="absolute left-1 top-1/2 h-7 w-7 -translate-y-1/2 rounded-full border-border/70 bg-background/95 shadow-sm sm:h-8 sm:w-8"
                  disabled={!canSendPtzCommands}
                  title={CAMERA_PTZ_ACTION_LABELS.pan_left}
                  aria-label={CAMERA_PTZ_ACTION_LABELS.pan_left}
                >
                  <MoveLeft className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => handlePTZAction("pan_right")}
                  className="absolute right-1 top-1/2 h-7 w-7 -translate-y-1/2 rounded-full border-border/70 bg-background/95 shadow-sm sm:h-8 sm:w-8"
                  disabled={!canSendPtzCommands}
                  title={CAMERA_PTZ_ACTION_LABELS.pan_right}
                  aria-label={CAMERA_PTZ_ACTION_LABELS.pan_right}
                >
                  <MoveRight className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => handlePTZAction("tilt_down")}
                  className="absolute bottom-1 left-1/2 h-7 w-7 -translate-x-1/2 rounded-full border-border/70 bg-background/95 shadow-sm sm:h-8 sm:w-8"
                  disabled={!canSendPtzCommands}
                  title={CAMERA_PTZ_ACTION_LABELS.tilt_down}
                  aria-label={CAMERA_PTZ_ACTION_LABELS.tilt_down}
                >
                  <MoveDown className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                </Button>
              </div>

              <div className="flex w-full max-w-[18rem] flex-col items-stretch gap-3">
                <div className="flex flex-wrap items-stretch justify-center gap-3">
                  <div className="min-w-[120px] flex-1 rounded-[1.15rem] border border-border/70 bg-muted/30 px-3 py-3 shadow-sm">
                    <div className="mb-2 text-center text-[10px] font-semibold uppercase tracking-[0.24em] text-muted-foreground">
                      Zoom
                    </div>
                    <div className="flex items-center justify-center gap-3">
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => handlePTZAction("zoom_in")}
                        className="h-8 w-8 rounded-full border-border/70 bg-background/95 shadow-sm"
                        disabled={!canSendPtzCommands}
                        title={CAMERA_PTZ_ACTION_LABELS.zoom_in}
                        aria-label={CAMERA_PTZ_ACTION_LABELS.zoom_in}
                      >
                        <ZoomIn className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => handlePTZAction("zoom_out")}
                        className="h-8 w-8 rounded-full border-border/70 bg-background/95 shadow-sm"
                        disabled={!canSendPtzCommands}
                        title={CAMERA_PTZ_ACTION_LABELS.zoom_out}
                        aria-label={CAMERA_PTZ_ACTION_LABELS.zoom_out}
                      >
                        <ZoomOut className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  <div className="min-w-[120px] flex-1 rounded-[1.15rem] border border-border/70 bg-muted/30 px-3 py-3 shadow-sm">
                    <div className="mb-2 text-center text-[10px] font-semibold uppercase tracking-[0.24em] text-muted-foreground">
                      Presets
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handlePTZAction("preset_1")}
                        className="h-8 min-w-8 rounded-full px-2.5 text-xs"
                        disabled={!canSendPtzCommands}
                        title={CAMERA_PTZ_ACTION_LABELS.preset_1}
                      >
                        1
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handlePTZAction("preset_2")}
                        className="h-8 min-w-8 rounded-full px-2.5 text-xs"
                        disabled={!canSendPtzCommands}
                        title={CAMERA_PTZ_ACTION_LABELS.preset_2}
                      >
                        2
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handlePTZAction("preset_3")}
                        className="h-8 min-w-8 rounded-full px-2.5 text-xs"
                        disabled={!canSendPtzCommands}
                        title={CAMERA_PTZ_ACTION_LABELS.preset_3}
                      >
                        3
                      </Button>
                    </div>
                  </div>
                </div>

                <Button
                  variant="secondary"
                  onClick={() => {
                    if (onCaptureSnapshot) {
                      void onCaptureSnapshot()
                    }
                  }}
                  className="w-full rounded-full px-4"
                  disabled={!canCaptureSnapshot}
                >
                  {snapshotBusy ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Camera className="mr-2 h-4 w-4" />
                  )}
                  Capture Snapshot
                </Button>
              </div>
            </div>
          </div>
        </div>
      </Card>
    </div>
  )
}
