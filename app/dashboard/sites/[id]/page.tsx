"use client"

import { type ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useParams, useSearchParams, useRouter } from "next/navigation" 
import Link from "next/link"
import {
  ArrowLeft,
  Camera,
  CameraOff,
  ChevronDown,
  ChevronUp,
  CheckCircle,
  Clock,
  Download,
  ExternalLink,
  FileText,
  LayoutGrid,
  MapPin,
  PlusCircle,
  Rows3,
  Upload,
  Users,
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { DestructiveConfirmationModal } from "@/components/dashboard/destructive-confirmation-modal"
import { Switch } from "@/components/ui/switch"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useAuth } from "@/components/auth/auth-provider"
import { apiClient } from "@/lib/api/client"
import { canAccessSite } from "@/lib/auth/access"
import { hasPermission } from "@/lib/auth/permissions"
import {
  formatCameraPtzActionLabel,
  type CameraPtzAction,
} from "@/lib/camera-ptz"
import {
  formatSnapshotVisibilityLabel,
  getSnapshotVisibilityBadgeClass,
} from "@/lib/camera-snapshot-curation"
import {
  getCameraOperationalReadiness,
  getReadinessBadgeClass,
} from "@/lib/camera-readiness"
import {
  resolveCameraLiveSessionUrl,
  resolveCameraLiveStatusUrl,
  resolveCameraPlaybackUrl,
} from "@/lib/camera-live-view"
import { fetchClientApi } from "@/lib/client-fetch"
import { getSnapshotPreviewUrl, useSiteSnapshots } from "@/lib/use-site-snapshots"
import { VideoPlayer, useStreamPlaybackFallback } from "@/components/dashboard/video-player"
import type {
  CameraSnapshot as StoredCameraSnapshot,
  SnapshotReportUsageState,
} from "@/lib/types"
import type { Camera as SiteCamera, ComplianceEvent, Photo, Report, Site, User } from "@/types"

function formatDate(value?: string): string {
  if (!value) {
    return "N/A"
  }
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    return value
  }
  return parsed.toLocaleString()
}

function formatProjectDate(value?: string): string {
  if (!value) {
    return "Not set"
  }

  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    return value
  }

  return parsed.toLocaleDateString()
}

function formatSnapshotLabel(value?: string): string {
  if (!value) {
    return "No saved snapshot yet"
  }

  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    return `Saved snapshot ${value}`
  }

  return `Saved snapshot ${parsed.toLocaleString()}`
}

function formatCaptureSourceLabel(value: StoredCameraSnapshot["capture_source"]): string {
  if (value === "manual") {
    return "Manual"
  }

  if (value === "report_request") {
    return "Report request"
  }

  return value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, " ")
}

function formatSnapshotReportUsageLabel(
  usageState: SnapshotReportUsageState,
  draftBindingCount: number,
  archivedBindingCount: number
) {
  if (usageState === "archived_evidence") {
    return archivedBindingCount > 1 ? `Archived by ${archivedBindingCount} reports` : "Archived evidence"
  }

  if (usageState === "draft_attached") {
    return draftBindingCount > 1 ? `Attached to ${draftBindingCount} drafts` : "Attached to draft"
  }

  return "Unbound"
}

function getSnapshotReportUsageBadgeClass(usageState: SnapshotReportUsageState) {
  if (usageState === "archived_evidence") {
    return "bg-slate-700/10 text-slate-700"
  }

  if (usageState === "draft_attached") {
    return "bg-indigo-500/10 text-indigo-700"
  }

  return "bg-muted text-muted-foreground"
}

function formatReportBindingSummary(
  reportNames: string[],
  fallbackLabel: string
) {
  if (reportNames.length === 0) {
    return fallbackLabel
  }

  if (reportNames.length === 1) {
    return reportNames[0]
  }

  if (reportNames.length === 2) {
    return `${reportNames[0]} and ${reportNames[1]}`
  }

  return `${reportNames[0]}, ${reportNames[1]}, and ${reportNames.length - 2} more`
}

interface CameraSurfacePreviewProps {
  cameraName: string
  streamUrl?: string
  savedSnapshotUrl?: string
  thumbnailUrl?: string
}

function CameraSurfacePreview({
  cameraName,
  streamUrl,
  savedSnapshotUrl,
  thumbnailUrl,
}: CameraSurfacePreviewProps) {
  const { shouldUseLiveView, shouldUseSavedSnapshot, markStreamReady, markStreamFailed } =
    useStreamPlaybackFallback(streamUrl, savedSnapshotUrl)

  if (shouldUseLiveView) {
    return (
      <video
        src={streamUrl}
        muted
        loop
        autoPlay
        playsInline
        onCanPlay={markStreamReady}
        onLoadedData={markStreamReady}
        onPlaying={markStreamReady}
        onError={markStreamFailed}
        className="h-full w-full object-cover"
      />
    )
  }

  if (shouldUseSavedSnapshot) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={savedSnapshotUrl}
        alt={`${cameraName} saved snapshot`}
        className="h-full w-full object-cover"
      />
    )
  }

  if (thumbnailUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={thumbnailUrl} alt={cameraName} className="h-full w-full object-cover" />
    )
  }

  return (
    <div className="flex h-full items-center justify-center text-muted-foreground">
      <Camera className="h-8 w-8" />
    </div>
  )
}

function timelineStatusClass(status: ComplianceEvent["status"]): string {
  if (status === "compliant") {
    return "bg-success/10 text-success"
  }
  if (status === "resolved") {
    return "bg-warning/10 text-warning"
  }
  return "bg-accent/10 text-accent"
}

function formatRoleLabel(role: User["role"]): string {
  if (role === "super_admin") {
    return "Super Admin"
  }
  if (role === "general_contractor") {
    return "General Contractor"
  }
  return role.charAt(0).toUpperCase() + role.slice(1)
}

function getSiteStatusBadgeClass(site: Site): string {
  if (site.lifecycleStatus === "pending" || site.status === "pending") {
    return "bg-muted text-muted-foreground"
  }

  const status = site.status
  if (status === "compliant") {
    return "bg-success/10 text-success"
  }
  if (status === "warning") {
    return "bg-warning/10 text-warning"
  }
  return "bg-destructive/10 text-destructive"
}

function getSiteStatusLabel(site: Site): string {
  if (site.lifecycleStatus === "pending" || site.status === "pending") {
    return "Compliance Pending"
  }

  const status = site.status
  if (status === "compliant") {
    return "Compliant"
  }
  if (status === "warning") {
    return "Warning"
  }
  return "Non-Compliant"
}

function getComplianceScoreClass(site: Site): string {
  if (site.status === "pending") {
    return "text-muted-foreground"
  }
  if (site.complianceScore >= 90) {
    return "text-success"
  }
  if (site.complianceScore >= 80) {
    return "text-warning"
  }
  return "text-destructive"
}

function getComplianceBarClass(site: Site): string {
  if (site.status === "pending") {
    return "bg-muted-foreground/40"
  }
  if (site.complianceScore >= 90) {
    return "bg-success"
  }
  if (site.complianceScore >= 80) {
    return "bg-warning"
  }
  return "bg-destructive"
}

export default function SiteDetailsPage() {
  const { user } = useAuth()
  const params = useParams<{ id: string | string[] }>()
  const searchParams = useSearchParams()
  const router = useRouter()
  const siteId = Array.isArray(params.id) ? params.id[0] : params.id
  const reportUploadInputRef = useRef<HTMLInputElement | null>(null)

  const [isLoading, setIsLoading] = useState(true)
  const [site, setSite] = useState<Site | null>(null)
  const [cameras, setCameras] = useState<SiteCamera[]>([])
  const [timeline, setTimeline] = useState<ComplianceEvent[]>([])
  const [reports, setReports] = useState<Report[]>([])
  const [photos, setPhotos] = useState<Photo[]>([])
  const [assignedUsers, setAssignedUsers] = useState<User[]>([])
  const [selectedCameraId, setSelectedCameraId] = useState("")
  const [cameraLayout, setCameraLayout] = useState<"focus" | "grid">("focus")
  const [showMetadataDetails, setShowMetadataDetails] = useState(false)
  const [showQrCodePanel, setShowQrCodePanel] = useState(false)
  const [stagedReportUploads, setStagedReportUploads] = useState<string[]>([])
  const [isCreatingReport, setIsCreatingReport] = useState(false)
  const [actionMessage, setActionMessage] = useState("")
  const [cameraControlMessage, setCameraControlMessage] = useState("")
  const [isSendingPtzCommand, setIsSendingPtzCommand] = useState(false)
  const [isCapturingSnapshot, setIsCapturingSnapshot] = useState(false)
  const [heroDisplayMode, setHeroDisplayMode] = useState<"live" | "snapshot">("live")
  const [heroRenderedMode, setHeroRenderedMode] = useState<"live" | "snapshot">("live")
  const [heroPlaybackNonce, setHeroPlaybackNonce] = useState(0)
  const [deletingSnapshotId, setDeletingSnapshotId] = useState("")
  const [snapshotPendingDelete, setSnapshotPendingDelete] = useState<StoredCameraSnapshot | null>(null)
  const [showSnapshotGallery, setShowSnapshotGallery] = useState(true)
  const [showArchivedEvidence, setShowArchivedEvidence] = useState(false)
  const [snapshotCategoryView, setSnapshotCategoryView] = useState<"saved" | "review">("saved")
  const [siteMediaMessage, setSiteMediaMessage] = useState("")
  const [selectedSnapshotId, setSelectedSnapshotId] = useState("")

  const isRestricted = Boolean(user && siteId && !canAccessSite(user, siteId))
  const canManageSnapshots = Boolean(user && hasPermission(user.role, "manage_cameras"))
  const canDeleteSnapshots = Boolean(
    user && (user.role === "admin" || user.role === "super_admin")
  )
  const {
    snapshots,
    latestSnapshotsByCameraId,
    mediaGallerySnapshots,
    reviewQueueSnapshots,
    archivedEvidenceSnapshots,
    isLoadingSnapshots,
    snapshotError,
    refreshSnapshots,
    upsertSnapshot,
    removeSnapshot,
  } = useSiteSnapshots(siteId, {
    enabled: !isRestricted,
    snapshotLimit: 48,
    galleryLimit: 12,
  })

  useEffect(() => {
    let isMounted = true

    const loadSiteData = async () => {
      if (!siteId || isRestricted) {
        if (isMounted) {
          setIsLoading(false)
        }
        return
      }

        const [
          siteRecord,
          siteTimeline,
          siteReports,
          sitePhotos,
          siteAssignedUsers,
          siteCameras,
        ] =
        await Promise.all([
          apiClient.sites.getById(siteId),
          apiClient.compliance.getEventsBySiteId(siteId),
          apiClient.reports.getBySiteId(siteId),
          apiClient.photos.getBySiteId(siteId),
          apiClient.sites.getAssignedUsers(siteId),
          apiClient.cameras.getBySiteId(siteId),
        ])

      if (!isMounted) {
        return
      }

      setSite(siteRecord ?? null)
      setTimeline(siteTimeline)
      setReports(siteReports)
      setPhotos(sitePhotos)
      setAssignedUsers(siteAssignedUsers)
      setCameras(siteCameras)
      setIsLoading(false)
    }

    loadSiteData()
    return () => {
      isMounted = false
    }
  }, [isRestricted, siteId])

  const sortedTimeline = useMemo(
    () =>
      [...timeline].sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      ),
    [timeline]
  )

  useEffect(() => {
    if (!cameras.length) {
      setSelectedCameraId("")
      setSelectedSnapshotId("")
      setHeroDisplayMode("live")
      setHeroRenderedMode("live")
      setHeroPlaybackNonce(0)
      return
    }

    setSelectedCameraId((currentValue) =>
      cameras.some((camera) => camera.id === currentValue) ? currentValue : cameras[0].id
    )
  }, [cameras])

  useEffect(() => {
    if (!selectedSnapshotId) {
      return
    }

    const snapshotStillExists = snapshots.some((snapshot) => snapshot.id === selectedSnapshotId)
    if (!snapshotStillExists) {
      setSelectedSnapshotId("")
      setHeroDisplayMode("live")
    }
  }, [selectedSnapshotId, snapshots])

  useEffect(() => {
    setHeroRenderedMode(heroDisplayMode)
  }, [heroDisplayMode, selectedCameraId, selectedSnapshotId])

  const canInitiateReports = Boolean(user && hasPermission(user.role, "initiate_inspections"))
  const currentCamera = cameras.find((camera) => camera.id === selectedCameraId) ?? cameras[0]
  const downloadableReports = useMemo(
    () =>
      reports
        .filter((report) => report.workflowStatus === "finalized" && Boolean(report.fileUrl))
        .sort(
          (a, b) =>
            new Date(b.finalizedAt ?? b.generatedAt).getTime() -
            new Date(a.finalizedAt ?? a.generatedAt).getTime()
        ),
    [reports]
  )
  const selectedSnapshot =
    selectedSnapshotId && currentCamera
      ? snapshots.find(
          (snapshot) => snapshot.id === selectedSnapshotId && snapshot.camera_id === currentCamera.id
        )
      : undefined
  const latestCameraSnapshot = currentCamera
    ? latestSnapshotsByCameraId.get(currentCamera.id)
    : undefined
  const currentCameraSnapshot =
    heroDisplayMode === "snapshot"
      ? selectedSnapshot ?? latestCameraSnapshot
      : latestCameraSnapshot
  const currentCameraPlaybackUrl = currentCamera
    ? resolveCameraPlaybackUrl({
        cameraId: currentCamera.id,
        streamUrl: currentCamera.streamUrl,
        streamProtocol: currentCamera.streamProtocol,
        liveRelayEnabled: currentCamera.liveRelayEnabled,
      })
    : undefined
  const currentCameraLiveSessionUrl = currentCamera
    ? resolveCameraLiveSessionUrl({
        cameraId: currentCamera.id,
        liveRelayEnabled: currentCamera.liveRelayEnabled,
      })
    : undefined
  const currentCameraLiveStatusUrl = currentCamera
    ? resolveCameraLiveStatusUrl({
        cameraId: currentCamera.id,
        liveRelayEnabled: currentCamera.liveRelayEnabled,
      })
    : undefined
  const currentCameraPlaybackProtocol =
    currentCamera?.liveRelayEnabled ? "hls" : currentCamera?.streamProtocol
  const currentCameraReadiness = currentCamera
    ? getCameraOperationalReadiness(currentCamera)
    : null
  const canControlCurrentCamera = Boolean(
    user &&
      currentCamera &&
      currentCamera.supportsPtz &&
      hasPermission(user.role, "manage_cameras")
  )
  const canCaptureCurrentCamera = Boolean(
    user &&
      currentCamera &&
      currentCamera.supportsSnapshot &&
      hasPermission(user.role, "view_cameras")
  )
  const hasMultipleCameras = cameras.length > 1
  const isPendingLifecycle = site?.lifecycleStatus === "pending"
  const hasAssignedCameras = cameras.length > 0
  const showCreationBanner = searchParams.get("created") === "1"
  const showCameraFeed = Boolean(site && !isPendingLifecycle && hasAssignedCameras)
  const verifiedSnapshotCameraCount = useMemo(
    () =>
      cameras.filter(
        (camera) => camera.lastSnapshotStatus === "captured" && Boolean(camera.lastSnapshotAt)
      ).length,
    [cameras]
  )

  const publicPortalUrl = site?.publicSlug
    ? `/public/jobsites/${site.publicSlug}`
    : null
  const qrCodeImageUrl =
    siteId && publicPortalUrl && !isPendingLifecycle ? `/api/sites/${siteId}/qr-code` : null
  const cameraNameById = useMemo(
    () => new Map(cameras.map((camera) => [camera.id, camera.name])),
    [cameras]
  )
  const activeSnapshotCollection =
    canManageSnapshots && snapshotCategoryView === "review"
      ? reviewQueueSnapshots
      : mediaGallerySnapshots
  const normalizedSnapshotError =
    snapshotError === "Unauthenticated"
      ? "Your session expired. Sign in again to refresh camera snapshots."
      : snapshotError

  const refreshCameraWorkspaceData = useCallback(async () => {
    if (!siteId) {
      return
    }

    const [, siteCameras] = await Promise.all([
      refreshSnapshots(),
      apiClient.cameras.getBySiteId(siteId),
    ])

    setCameras(siteCameras)
  }, [refreshSnapshots, siteId])

  useEffect(() => {
    if (!qrCodeImageUrl) {
      setShowQrCodePanel(false)
    }
  }, [qrCodeImageUrl])

  const handleCaptureSnapshot = async () => {
    if (!currentCamera) {
      return
    }

    if (!canCaptureCurrentCamera) {
      setCameraControlMessage(
        "Snapshot capture is unavailable for this camera or your current access level."
      )
      return
    }

    setIsCapturingSnapshot(true)
    setCameraControlMessage("")

    try {
      const snapshot = await fetchClientApi<StoredCameraSnapshot>(`/api/cameras/${currentCamera.id}/snapshot`, {
        method: "POST",
        body: JSON.stringify({ capture_source: "manual" }),
      })

      upsertSnapshot(snapshot)
      setSelectedSnapshotId(snapshot.id)
      setHeroDisplayMode("snapshot")
      setCameras((currentCameras) =>
        currentCameras.map((camera) =>
          camera.id === currentCamera.id
            ? {
                ...camera,
                lastSnapshotAt: snapshot.captured_at,
                lastSnapshotStatus: "captured",
              }
            : camera,
        ),
      )
      setCameraControlMessage(
        `Captured a fresh snapshot from ${currentCamera.name}. The hero is now showing that saved still image.`
      )
      void refreshCameraWorkspaceData()
    } catch (error) {
      setCameraControlMessage(
        error instanceof Error
          ? `Snapshot capture failed: ${error.message}`
          : "Snapshot capture failed."
      )
    } finally {
      setIsCapturingSnapshot(false)
    }
  }

  const handleHeroDisplayModeChange = useCallback(
    (mode: "live" | "snapshot") => {
      setHeroRenderedMode(mode)

      if (mode === "snapshot" && heroDisplayMode === "live") {
        setCameraControlMessage(
          currentCameraSnapshot
            ? `Live stream became unavailable for ${currentCamera?.name ?? "the selected camera"}. The hero switched to the latest saved snapshot automatically.`
            : `Live stream became unavailable for ${currentCamera?.name ?? "the selected camera"}.`
        )
      }
    },
    [currentCamera, currentCameraSnapshot, heroDisplayMode]
  )

  const handleCreateReport = async () => {
    if (!site || !siteId) {
      return
    }

    setIsCreatingReport(true)
    setActionMessage("")

    try {
      const newReport = await fetchClientApi<Report>("/api/reports", {
        method: "POST",
        body: JSON.stringify({
          site_id: siteId,
          name: `${site.name} Weekly Inspection`,
          type: "weekly",
          format: "pdf",
          workflow_status: "draft",
          metadata: {
            created_from: "jobsite_detail_page",
          },
        }),
      })

      router.push(
        `/audit?site_id=${encodeURIComponent(siteId)}&report_id=${encodeURIComponent(newReport.id)}`
      )

    } catch (error) {
      setActionMessage(
        error instanceof Error ? error.message : "Unable to create a draft report."
      )
    } finally {
      setIsCreatingReport(false)
    }
  }

  const handlePtzAction = async (action: CameraPtzAction) => {
    if (!currentCamera) {
      return
    }

    if (!canControlCurrentCamera) {
      setCameraControlMessage(
        "PTZ control is unavailable for this camera or your current access level."
      )
      return
    }

    const targetCamera = currentCamera
    setIsSendingPtzCommand(true)
    if (heroDisplayMode === "snapshot") {
      setHeroDisplayMode("live")
    }
    setCameraControlMessage("")

    try {
      await fetchClientApi<{
        action: string
        applied_at: string
        metadata?: Record<string, unknown>
      }>(`/api/cameras/${targetCamera.id}/ptz`, {
        method: "POST",
        body: JSON.stringify({ action }),
      })
      setHeroPlaybackNonce((currentValue) => currentValue + 1)
      setCameraControlMessage(
        `${formatCameraPtzActionLabel(action)} command sent to ${targetCamera.name}. The hero is back on live view so you can monitor movement, and you can capture a fresh snapshot to verify the new position.`
      )
    } catch (error) {
      setCameraControlMessage(
        error instanceof Error
          ? `PTZ command failed: ${error.message}`
          : "PTZ command failed."
      )
    } finally {
      setIsSendingPtzCommand(false)
    }
  }

  const handleSnapshotVisibilityUpdate = async (
    snapshot: StoredCameraSnapshot,
    visibilityState: "gallery" | "transient"
  ) => {
    if (!canManageSnapshots) {
      setSiteMediaMessage("Only camera managers can curate snapshot visibility.")
      return
    }

    try {
      const updatedSnapshot = await fetchClientApi<StoredCameraSnapshot>(`/api/snapshots/${snapshot.id}`, {
        method: "PATCH",
        body: JSON.stringify({ visibility_state: visibilityState }),
      })

      upsertSnapshot(updatedSnapshot)
      setSiteMediaMessage(
        visibilityState === "gallery"
          ? "Snapshot kept in the curated gallery. It will remain visible in the default gallery view."
          : "Snapshot moved back to the review queue. It is still retained as a transient capture and may still appear in the hero if it remains the latest snapshot for that camera."
      )
      void refreshSnapshots()
    } catch (error) {
      setSiteMediaMessage(
        error instanceof Error
          ? `Snapshot curation failed: ${error.message}`
          : "Snapshot curation failed."
      )
    }
  }

  const handleDeleteSnapshot = async (snapshot: StoredCameraSnapshot) => {
    if (!canDeleteSnapshots) {
      setSiteMediaMessage("Only admins and super admins can permanently delete review-queue captures.")
      return
    }

    setDeletingSnapshotId(snapshot.id)

    try {
      const deletedSnapshot = await fetchClientApi<StoredCameraSnapshot>(`/api/snapshots/${snapshot.id}`, {
        method: "DELETE",
      })

      removeSnapshot(snapshot.id)
      setSiteMediaMessage(
        deletedSnapshot.storage_delete_status === "deleted"
          ? "Transient capture deleted. The stored snapshot object was removed successfully."
          : "Transient capture deleted from the workspace. Storage cleanup is pending and will be retried later."
      )
      void refreshSnapshots()
    } catch (error) {
      setSiteMediaMessage(
        error instanceof Error
          ? `Snapshot deletion failed: ${error.message}`
          : "Snapshot deletion failed."
      )
    } finally {
      setDeletingSnapshotId("")
      setSnapshotPendingDelete(null)
    }
  }

  const handleStagePdfUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const fileNames = Array.from(event.target.files ?? [])
      .map((file) => file.name)
      .filter(Boolean)

    setStagedReportUploads(fileNames)
    setActionMessage(
      fileNames.length > 0
        ? "PDFs staged locally from the jobsite page. Storage wiring is still pending."
        : ""
    )

    event.target.value = ""
  }

  useEffect(() => {
    if (!normalizedSnapshotError) {
      return
    }

    setSiteMediaMessage(normalizedSnapshotError)
  }, [normalizedSnapshotError])

  if (isLoading || (cameras.length > 0 && snapshots.length === 0 && isLoadingSnapshots)) {
    return (
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-foreground">Site Details</h1>
        <p className="text-muted-foreground">Loading site data...</p>
      </div>
    )
  }

  if (isRestricted) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold text-foreground">Site Access Restricted</h1>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">
              This site is not assigned to your account.
            </p>
            <Button asChild variant="outline" className="mt-4">
              <Link href="/dashboard/jobsites">Back to Jobsites</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (!site) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold text-foreground">Site Not Found</h1>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">
              No site record exists for this route.
            </p>
            <Button asChild variant="outline" className="mt-4">
              <Link href="/dashboard/jobsites">Back to Jobsites</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="space-y-4 rounded-2xl border border-border bg-gradient-to-br from-background via-background to-muted/30 p-4 sm:p-5">
        <div className="flex items-start gap-3 sm:items-center sm:gap-4">
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 shrink-0 sm:h-10 sm:w-10"
            asChild
          >
            <Link href="/dashboard/jobsites">
              <ArrowLeft className="h-5 w-5" />
            </Link>
          </Button>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <h1 className="truncate text-xl font-bold text-foreground sm:text-2xl">
                {site.name}
              </h1>
              <Badge className={getSiteStatusBadgeClass(site)}>
                {getSiteStatusLabel(site)}
              </Badge>
              <Badge variant="outline">
                {site.lifecycleStatus === "pending"
                  ? "Pending"
                  : site.needsReview
                    ? "Needs review"
                    : site.lifecycleStatus === "archived"
                      ? "Archived"
                      : "Active"}
              </Badge>
              {!isPendingLifecycle && site.lastInspection && (
                <Badge className="bg-accent/10 text-accent">Inspection ready</Badge>
              )}
            </div>
            <div className="mt-1 flex items-center gap-1 text-muted-foreground">
              <MapPin className="h-4 w-4" />
              {site.location}
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowMetadataDetails((currentValue) => !currentValue)}
          >
            {showMetadataDetails ? (
              <>
                <ChevronUp className="mr-2 h-4 w-4" />
                Collapse Details
              </>
            ) : (
              <>
                <ChevronDown className="mr-2 h-4 w-4" />
                Expand Details
              </>
            )}
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-lg border border-border bg-background/80 p-3">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Compliance</p>
            <p className="mt-1 font-semibold text-foreground">{site.complianceScore}%</p>
          </div>
          <div className="rounded-lg border border-border bg-background/80 p-3">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Lifecycle</p>
            <p className="mt-1 font-semibold text-foreground">
              {site.lifecycleStatus === "pending"
                ? "Pending approval"
                : site.lifecycleStatus === "archived"
                  ? "Archived"
                  : site.needsReview
                    ? "Needs review"
                    : "Active"}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-background/80 p-3">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Assigned Team</p>
            <p className="mt-1 font-semibold text-foreground">{assignedUsers.length} users</p>
          </div>
          <div className="rounded-lg border border-border bg-background/80 p-3">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Camera Coverage</p>
            <p className="mt-1 font-semibold text-foreground">
              {isPendingLifecycle ? "Pending activation" : `${cameras.length} connected`}
            </p>
          </div>
        </div>

        {showMetadataDetails && (
          <div className="grid gap-4 rounded-xl border border-border bg-background/80 p-4 md:grid-cols-2 xl:grid-cols-4">
            <div>
              <p className="text-sm text-muted-foreground">Project Manager</p>
              <p className="font-medium text-foreground">{site.projectManager || "Not set"}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Site Contact</p>
              <p className="font-medium text-foreground">
                {site.siteContactName || site.phone || "Not set"}
              </p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Project Start</p>
              <p className="font-medium text-foreground">{formatProjectDate(site.startDate)}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Estimated Completion</p>
              <p className="font-medium text-foreground">
                {formatProjectDate(site.estimatedCompletion)}
              </p>
            </div>
          </div>
        )}
      </div>

      {showCreationBanner && (
        <Card className="border-success/30 bg-success/5">
          <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="font-medium text-foreground">
                {isPendingLifecycle
                  ? "Project submitted successfully"
                  : "Jobsite created successfully"}
              </p>
              <p className="text-sm text-muted-foreground">
                {isPendingLifecycle
                  ? "This contractor-submitted jobsite is awaiting admin approval. Cameras and live monitoring will appear after activation."
                  : "The new jobsite is active and ready for ongoing monitoring workflows."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href="/dashboard/jobsites">Back to Jobsites</Link>
              </Button>
              <Button asChild size="sm">
                <Link href="/dashboard">Open Dashboard</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {actionMessage && (
        <p className="rounded-md border border-border bg-muted/50 px-3 py-2 text-sm text-foreground">
          {actionMessage}
        </p>
      )}
      <div className="space-y-4">
        {showCameraFeed ? (
          <div className="space-y-4">
            {hasMultipleCameras && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/20 p-3">
                <div>
                  <p className="font-medium text-foreground">Camera Command Center</p>
                  <p className="text-sm text-muted-foreground">
                    Switch between focused PTZ control and a multi-camera monitoring grid.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {cameraLayout === "focus" && currentCamera && (
                    <div className="min-w-[220px]">
                      <Select
                        value={currentCamera.id}
                        onValueChange={(value) => {
                          setSelectedCameraId(value)
                          setSelectedSnapshotId("")
                          setHeroDisplayMode("live")
                          setHeroPlaybackNonce((currentValue) => currentValue + 1)
                          setCameraControlMessage("Switched the hero back to live view for the selected camera.")
                        }}
                      >
                        <SelectTrigger aria-label="Focused camera selection" className="bg-background">
                          <SelectValue placeholder="Choose focused camera" />
                        </SelectTrigger>
                        <SelectContent>
                          {cameras.map((camera) => (
                            <SelectItem key={camera.id} value={camera.id}>
                              {camera.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                  <Button
                    variant={cameraLayout === "focus" ? "default" : "outline"}
                    size="sm"
                    onClick={() => setCameraLayout("focus")}
                  >
                    <Rows3 className="mr-2 h-4 w-4" />
                    Focus View
                  </Button>
                  <Button
                    variant={cameraLayout === "grid" ? "default" : "outline"}
                    size="sm"
                    onClick={() => setCameraLayout("grid")}
                  >
                    <LayoutGrid className="mr-2 h-4 w-4" />
                    Grid View
                  </Button>
                </div>
              </div>
            )}

            {cameraLayout === "focus" ? (
              <>
                <Card>
                  <CardContent className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <p className="text-sm font-medium text-foreground">Hero Display Mode</p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant={heroRenderedMode === "live" ? "default" : "outline"}
                        onClick={() => {
                          setHeroDisplayMode("live")
                          setHeroPlaybackNonce((currentValue) => currentValue + 1)
                          setCameraControlMessage(
                            `Showing the live feed for ${currentCamera?.name ?? "the selected camera"}.`
                          )
                        }}
                        disabled={!currentCameraPlaybackUrl}
                      >
                        View Live Feed
                      </Button>
                      <Button
                        size="sm"
                        variant={heroRenderedMode === "snapshot" ? "default" : "outline"}
                        onClick={() => {
                          setHeroDisplayMode("snapshot")
                          setCameraControlMessage(
                            currentCameraSnapshot
                              ? `Showing the saved snapshot for ${currentCamera?.name ?? "the selected camera"} in the hero.`
                              : "No saved snapshot is available for the selected camera yet."
                          )
                        }}
                        disabled={!currentCameraSnapshot}
                      >
                        View Snapshot
                      </Button>
                    </div>
                  </CardContent>
                </Card>
                <div className="w-full">
                  <VideoPlayer
                    key={`${currentCamera?.id ?? "camera"}-${heroDisplayMode}-${heroPlaybackNonce}-${selectedSnapshotId || "latest"}`}
                    cameraName={currentCamera?.name ?? `${site.name} - Main Feed`}
                    streamUrl={currentCameraPlaybackUrl}
                    streamProtocol={currentCameraPlaybackProtocol}
                    liveSessionUrl={currentCameraLiveSessionUrl}
                    liveStatusUrl={currentCameraLiveStatusUrl}
                    forceSnapshotView={heroDisplayMode === "snapshot"}
                    savedSnapshotUrl={getSnapshotPreviewUrl(currentCameraSnapshot)}
                    savedSnapshotCapturedAt={currentCameraSnapshot?.captured_at}
                    statusMessage={cameraControlMessage}
                    ptzEnabled={canControlCurrentCamera}
                    ptzBusy={isSendingPtzCommand}
                    onPtzAction={handlePtzAction}
                    snapshotEnabled={canCaptureCurrentCamera}
                    snapshotBusy={isCapturingSnapshot}
                    onCaptureSnapshot={handleCaptureSnapshot}
                    onDisplayModeChange={handleHeroDisplayModeChange}
                    className="w-full"
                  />
                </div>
                {currentCamera && currentCameraReadiness && (
                  <Card>
                    <CardContent className="space-y-3 p-4">
                      <div>
                        <p className="text-sm font-medium text-foreground">Camera Readiness</p>
                        <p className="text-sm text-muted-foreground">
                          Current operational state for {currentCamera.name}.
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Badge className={getReadinessBadgeClass(currentCameraReadiness.snapshot.tone)}>
                          {currentCameraReadiness.snapshot.label}
                        </Badge>
                        <Badge className={getReadinessBadgeClass(currentCameraReadiness.liveView.tone)}>
                          {currentCameraReadiness.liveView.label}
                        </Badge>
                        <Badge className={getReadinessBadgeClass(currentCameraReadiness.control.tone)}>
                          {currentCameraReadiness.control.label}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {currentCameraReadiness.detail}
                      </p>
                    </CardContent>
                  </Card>
                )}
              </>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {cameras.map((camera) => {
                  const latestSnapshot = latestSnapshotsByCameraId.get(camera.id)
                  const snapshotPreviewUrl = getSnapshotPreviewUrl(latestSnapshot)
                  const cameraReadiness = getCameraOperationalReadiness(camera)

                  return (
                    <Card key={camera.id} className="overflow-hidden">
                      <div className="aspect-video bg-black">
                        <CameraSurfacePreview
                          cameraName={camera.name}
                          streamUrl={camera.streamUrl}
                          savedSnapshotUrl={snapshotPreviewUrl}
                          thumbnailUrl={camera.thumbnailUrl}
                        />
                      </div>
                      <CardContent className="space-y-1 p-4">
                        <p className="font-medium text-foreground">{camera.name}</p>
                        <p className="text-sm text-muted-foreground">
                          {camera.location || "Monitoring camera"}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <Badge className={getReadinessBadgeClass(cameraReadiness.snapshot.tone)}>
                            {cameraReadiness.snapshot.label}
                          </Badge>
                          <Badge className={getReadinessBadgeClass(cameraReadiness.liveView.tone)}>
                            {cameraReadiness.liveView.label}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {formatSnapshotLabel(latestSnapshot?.captured_at)}
                        </p>
                      </CardContent>
                    </Card>
                  )
                })}
              </div>
            )}
          </div>
        ) : isPendingLifecycle ? (
          <Card className="border-warning/30 bg-warning/5">
            <CardContent className="flex flex-col gap-5 p-6">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-warning/10">
                  <Clock className="h-5 w-5 text-warning" />
                </div>
                <div className="space-y-2">
                  <p className="text-lg font-semibold text-foreground">
                    Jobsite pending approval
                  </p>
                  <p className="text-sm text-muted-foreground">
                    This project is visible to you for tracking purposes, but it is not yet an active monitoring site. An admin or super admin must review and approve it before cameras, inspections, and live monitoring become available.
                  </p>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-lg border border-border bg-background/80 p-4">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">
                    Lifecycle
                  </p>
                  <p className="mt-2 font-medium text-foreground">Pending approval</p>
                </div>
                <div className="rounded-lg border border-border bg-background/80 p-4">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">
                    Submitted
                  </p>
                  <p className="mt-2 font-medium text-foreground">
                    {formatDate(site.createdAt)}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-background/80 p-4">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">
                    Cameras
                  </p>
                  <p className="mt-2 font-medium text-foreground">Available after activation</p>
                </div>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card className="border-border bg-muted/20">
            <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-start">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent/10">
                <CameraOff className="h-5 w-5 text-accent" />
              </div>
              <div className="space-y-2">
                <p className="text-lg font-semibold text-foreground">
                  No cameras assigned yet
                </p>
                <p className="text-sm text-muted-foreground">
                  This jobsite is active, but no cameras have been assigned yet. Camera feeds will appear here once an admin or super admin links monitoring hardware to this jobsite in Management.
                </p>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Compliance Score
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-end gap-2">
              <span className={`text-4xl font-bold ${getComplianceScoreClass(site)}`}>
                {site.complianceScore}%
              </span>
            </div>
            {site.status === "pending" && (
              <p className="mt-2 text-sm text-muted-foreground">
                Score remains at 0% until inspections are submitted and evaluated.
              </p>
            )}
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
              <div
                className={`h-full rounded-full ${getComplianceBarClass(site)}`}
                style={{ width: `${site.complianceScore}%` }}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Last Inspection
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-accent" />
              <span className="text-sm font-semibold text-foreground">
                {isPendingLifecycle
                  ? "Begins after approval"
                  : site.lastInspection || "No inspections recorded yet"}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Active Cameras
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Camera className="h-5 w-5 text-accent" />
              <span className="text-lg font-semibold text-foreground">
                {isPendingLifecycle
                  ? "Pending activation"
                  : hasAssignedCameras
                    ? `${cameras.length} Assigned`
                    : "0 Assigned"}
              </span>
            </div>
            {!isPendingLifecycle && hasAssignedCameras && (
              <p className="mt-2 text-sm text-muted-foreground">
                {verifiedSnapshotCameraCount} snapshot verified
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Site Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="text-sm text-muted-foreground">Project Manager</p>
              <p className="font-medium text-foreground">
                {site.projectManager || "Not set"}
              </p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Contact</p>
              <p className="font-medium text-foreground">{site.phone || "Not set"}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Project Start</p>
              <p className="font-medium text-foreground">
                {formatProjectDate(site.startDate)}
              </p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Est. Completion</p>
              <p className="font-medium text-foreground">
                {formatProjectDate(site.estimatedCompletion)}
              </p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Lifecycle</p>
              <p className="font-medium text-foreground">
                {site.lifecycleStatus === "pending"
                  ? "Pending approval"
                  : site.needsReview
                    ? "Active with review flag"
                    : site.lifecycleStatus === "archived"
                      ? "Archived"
                      : "Active"}
              </p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Created At</p>
              <p className="font-medium text-foreground">
                {formatDate(site.createdAt)}
              </p>
            </div>
            {site.publicSlug && (
              <div>
                <p className="text-sm text-muted-foreground">Public Report Portal</p>
                <Button asChild variant="outline" size="sm" className="mt-2">
                  <Link href={`/public/jobsites/${site.publicSlug}`} target="_blank">
                    <ExternalLink className="mr-2 h-4 w-4" />
                    Open Public Reports
                  </Link>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Compliance Timeline</CardTitle>
          </CardHeader>
          <CardContent>
            {sortedTimeline.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                FRONTEND-PLACEHOLDER: No compliance events yet for this new site.
              </p>
            ) : (
              <div className="space-y-4">
                {sortedTimeline.map((event, index) => (
                  <div key={event.id} className="flex gap-4">
                    <div className="flex flex-col items-center">
                      <div
                        className={`flex h-8 w-8 items-center justify-center rounded-full ${timelineStatusClass(
                          event.status
                        )}`}
                      >
                        <CheckCircle className="h-4 w-4" />
                      </div>
                      {index < sortedTimeline.length - 1 && (
                        <div className="mt-2 h-full w-px bg-border" />
                      )}
                    </div>
                    <div className="flex-1 pb-4">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="font-medium text-foreground">{event.title}</p>
                          <p className="text-sm text-muted-foreground">
                            {event.description}
                          </p>
                        </div>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {formatDate(event.timestamp)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="photos" className="space-y-4">
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1 rounded-xl border border-border bg-muted/50 p-1.5 shadow-sm">
          <TabsTrigger
            value="photos"
            className="min-h-10 rounded-lg px-4 py-2 text-sm font-semibold text-muted-foreground data-[state=active]:border-border data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm"
          >
            Site Media
          </TabsTrigger>
          <TabsTrigger
            value="reports"
            className="min-h-10 rounded-lg px-4 py-2 text-sm font-semibold text-muted-foreground data-[state=active]:border-border data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm"
          >
            Downloadable Reports
          </TabsTrigger>
          <TabsTrigger
            value="team"
            className="min-h-10 rounded-lg px-4 py-2 text-sm font-semibold text-muted-foreground data-[state=active]:border-border data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm"
          >
            Assigned Users
          </TabsTrigger>
        </TabsList>

        <TabsContent value="photos">
          <Card>
            <CardHeader>
              <CardTitle>Site Media Workspace</CardTitle>
            </CardHeader>
            <CardContent className="space-y-8">
              <div className="space-y-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium text-foreground">Camera Snapshots</p>
                      <Badge variant="outline">
                        {snapshotCategoryView === "review" && canManageSnapshots
                          ? `${reviewQueueSnapshots.length} in review`
                          : `${mediaGallerySnapshots.length} saved`}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {canManageSnapshots && snapshotCategoryView === "review"
                        ? "Review queue contains recent transient captures. Save the useful stills to the gallery and let the rest age out through retention policy later."
                        : "Saved snapshots are the curated stills worth keeping visible for inspection and report review. Recent transient captures stay in the review queue until a camera manager saves them."}
                    </p>
                    {currentCamera && (
                      <p className="text-xs text-muted-foreground">
                        Selected camera: {currentCamera.name}
                      </p>
                    )}
                    <div className="min-h-5 text-xs text-muted-foreground" aria-live="polite">
                      {siteMediaMessage || "\u00A0"}
                    </div>
                  </div>
                  <div className="flex w-full flex-col items-stretch gap-3 sm:w-[18rem] sm:shrink-0">
                    {canManageSnapshots && (
                      <div className="flex min-h-[4.5rem] items-center justify-between gap-3 rounded-xl border border-border bg-muted/40 px-3 py-2">
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-sm font-semibold text-foreground">
                            {snapshotCategoryView === "review"
                              ? "Viewing review queue"
                              : "Viewing saved snapshots"}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {snapshotCategoryView === "review"
                              ? `${reviewQueueSnapshots.length} transient captures awaiting review`
                              : `${mediaGallerySnapshots.length} curated stills ready for inspection`}
                          </p>
                        </div>
                        <Switch
                          checked={snapshotCategoryView === "review"}
                          onCheckedChange={(checked) =>
                            setSnapshotCategoryView(checked ? "review" : "saved")
                          }
                          aria-label="Switch snapshot category view"
                          className="data-[state=checked]:bg-accent data-[state=unchecked]:bg-sky-600 border-white/10 shadow-sm"
                        />
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowSnapshotGallery((currentValue) => !currentValue)}
                    className="self-start sm:ml-auto"
                  >
                    {showSnapshotGallery ? (
                      <>
                        <ChevronUp className="mr-2 h-4 w-4" />
                        Collapse snapshots
                      </>
                    ) : (
                      <>
                        <ChevronDown className="mr-2 h-4 w-4" />
                        Expand snapshots
                      </>
                    )}
                  </Button>
                </div>
                {showSnapshotGallery &&
                  (activeSnapshotCollection.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      {canManageSnapshots && snapshotCategoryView === "review"
                        ? "No transient captures are awaiting review right now."
                        : "No saved camera snapshots are visible yet."}
                    </p>
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                      {activeSnapshotCollection.map((snapshot) => {
                        const snapshotCameraName =
                          cameraNameById.get(snapshot.camera_id) ?? "Camera snapshot"
                        const isCurrentCameraSnapshot = snapshot.camera_id === currentCamera?.id
                        const reportUsageState = snapshot.report_usage_state ?? "unbound"
                        const draftBindingCount = snapshot.draft_report_bindings.length
                        const archivedBindingCount = snapshot.archived_report_bindings.length
                        const isArchivedEvidence = reportUsageState === "archived_evidence"
                        const archivedBindingNames = snapshot.archived_report_bindings
                          .map((binding) => binding.report_name?.trim())
                          .filter((name): name is string => Boolean(name))
                        const canSaveTransientCapture =
                          canManageSnapshots && snapshot.visibility_state === "transient"
                        const canMoveSnapshotToReviewQueue =
                          canManageSnapshots &&
                          snapshot.visibility_state !== "transient" &&
                          reportUsageState === "unbound"
                        const canDeleteReviewCapture =
                          canDeleteSnapshots &&
                          snapshot.visibility_state === "transient" &&
                          reportUsageState === "unbound"
                        const totalActionCount =
                          1 +
                          (canSaveTransientCapture ? 1 : 0) +
                          (canMoveSnapshotToReviewQueue ? 1 : 0) +
                          (canDeleteReviewCapture ? 1 : 0)
                        const actionGridClass =
                          totalActionCount >= 3
                            ? "grid-cols-1 md:grid-cols-2 min-[1450px]:grid-cols-3"
                            : totalActionCount === 2
                              ? "grid-cols-1 min-[1180px]:grid-cols-2"
                              : "grid-cols-1"

                        return (
                          <div
                            key={snapshot.id}
                            className="flex h-full flex-col overflow-hidden rounded-lg border border-border bg-background"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={getSnapshotPreviewUrl(snapshot)}
                              alt={`${snapshotCameraName} snapshot`}
                              className="aspect-video w-full object-cover"
                            />
                            <div className="flex flex-1 flex-col space-y-3 p-3">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="font-medium text-foreground">{snapshotCameraName}</p>
                                  {isCurrentCameraSnapshot && (
                                    <Badge className="bg-accent/10 text-accent">
                                      Current camera
                                    </Badge>
                                  )}
                                  {heroDisplayMode === "snapshot" && snapshot.id === currentCameraSnapshot?.id && (
                                    <Badge className="bg-primary/10 text-primary">
                                      Displayed in hero
                                    </Badge>
                                  )}
                                  <Badge
                                    className={getSnapshotVisibilityBadgeClass(
                                      snapshot.visibility_state
                                    )}
                                  >
                                    {formatSnapshotVisibilityLabel(snapshot.visibility_state)}
                                  </Badge>
                                  {reportUsageState !== "unbound" && (
                                    <Badge
                                      className={getSnapshotReportUsageBadgeClass(reportUsageState)}
                                    >
                                      {formatSnapshotReportUsageLabel(
                                        reportUsageState,
                                        draftBindingCount,
                                        archivedBindingCount
                                      )}
                                    </Badge>
                                  )}
                                  <Badge variant="outline">
                                    {formatCaptureSourceLabel(snapshot.capture_source)}
                                  </Badge>
                                </div>
                                <p className="text-xs text-muted-foreground">
                                  {formatSnapshotLabel(snapshot.captured_at)}
                                </p>
                                {isArchivedEvidence && (
                                  <p className="text-xs text-muted-foreground">
                                    Archived by:{" "}
                                    {formatReportBindingSummary(
                                      archivedBindingNames,
                                      archivedBindingCount > 1
                                        ? `${archivedBindingCount} finalized reports`
                                        : "Finalized report"
                                    )}
                                  </p>
                                )}
                              </div>
                              <div
                                className={`mt-auto grid gap-2 pt-1 ${actionGridClass}`}
                              >
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setSelectedCameraId(snapshot.camera_id)
                                    setSelectedSnapshotId(snapshot.id)
                                    setHeroDisplayMode("snapshot")
                                    setSiteMediaMessage(
                                      `Showing the selected ${snapshotCameraName} snapshot in the hero viewer.`
                                    )
                                    setCameraControlMessage(
                                      `The hero is showing a saved snapshot from ${snapshotCameraName}. Switch back to live feed any time from the hero controls.`
                                    )
                                  }}
                                  className="h-auto min-h-9 w-full min-w-0 justify-center whitespace-normal break-words border-primary/30 bg-primary/5 px-2 py-2 text-center text-xs leading-tight text-primary shadow-sm hover:bg-primary/10 hover:text-primary sm:text-sm"
                                >
                                  View snapshot
                                </Button>
                                {canSaveTransientCapture && (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                      handleSnapshotVisibilityUpdate(snapshot, "gallery")
                                    }
                                    className="h-auto min-h-9 w-full min-w-0 justify-center whitespace-normal break-words border-emerald-500/30 bg-emerald-500/10 px-2 py-2 text-center text-xs leading-tight text-emerald-700 shadow-sm hover:bg-emerald-500/15 hover:text-emerald-800 sm:text-sm"
                                  >
                                    Save to gallery
                                  </Button>
                                )}
                                {canMoveSnapshotToReviewQueue && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() =>
                                      handleSnapshotVisibilityUpdate(snapshot, "transient")
                                    }
                                    className="h-auto min-h-9 w-full min-w-0 justify-center whitespace-normal break-words border border-amber-500/25 bg-amber-500/10 px-2 py-2 text-center text-xs leading-tight text-amber-700 shadow-sm hover:bg-amber-500/15 hover:text-amber-800 sm:text-sm"
                                  >
                                    Move to review queue
                                  </Button>
                                )}
                                {canDeleteReviewCapture && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setSnapshotPendingDelete(snapshot)}
                                    disabled={deletingSnapshotId === snapshot.id}
                                    className="h-auto min-h-9 w-full min-w-0 justify-center whitespace-normal break-words border border-destructive/25 bg-destructive/10 px-2 py-2 text-center text-xs leading-tight text-destructive shadow-sm hover:bg-destructive/15 hover:text-destructive sm:text-sm"
                                  >
                                    {deletingSnapshotId === snapshot.id ? "Deleting..." : "Delete capture"}
                                  </Button>
                                )}
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  ))}
                {archivedEvidenceSnapshots.length > 0 && (
                  <div className="space-y-3 rounded-xl border border-border bg-muted/10 p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-medium text-foreground">Archived report evidence</p>
                          <Badge variant="outline">
                            {archivedEvidenceSnapshots.length} protected
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          Snapshots already used by finalized or published reports are archived here and kept out of the active saved and review queues.
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setShowArchivedEvidence((currentValue) => !currentValue)}
                        className="self-start"
                      >
                        {showArchivedEvidence ? (
                          <>
                            <ChevronUp className="mr-2 h-4 w-4" />
                            Collapse archive
                          </>
                        ) : (
                          <>
                            <ChevronDown className="mr-2 h-4 w-4" />
                            Show archive
                          </>
                        )}
                      </Button>
                    </div>
                    {showArchivedEvidence && (
                      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                        {archivedEvidenceSnapshots.map((snapshot) => {
                          const snapshotCameraName =
                            cameraNameById.get(snapshot.camera_id) ?? "Camera snapshot"
                          const archivedBindingNames = snapshot.archived_report_bindings
                            .map((binding) => binding.report_name?.trim())
                            .filter((name): name is string => Boolean(name))

                          return (
                            <div
                              key={snapshot.id}
                              className="flex h-full flex-col overflow-hidden rounded-lg border border-border bg-background"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={getSnapshotPreviewUrl(snapshot)}
                                alt={`${snapshotCameraName} archived evidence snapshot`}
                                className="aspect-video w-full object-cover"
                              />
                              <div className="flex flex-1 flex-col space-y-3 p-3">
                                <div className="space-y-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <p className="font-medium text-foreground">{snapshotCameraName}</p>
                                    <Badge className={getSnapshotVisibilityBadgeClass(snapshot.visibility_state)}>
                                      {formatSnapshotVisibilityLabel(snapshot.visibility_state)}
                                    </Badge>
                                    <Badge className={getSnapshotReportUsageBadgeClass("archived_evidence")}>
                                      {formatSnapshotReportUsageLabel(
                                        "archived_evidence",
                                        snapshot.draft_report_bindings.length,
                                        snapshot.archived_report_bindings.length
                                      )}
                                    </Badge>
                                    <Badge variant="outline">
                                      {formatCaptureSourceLabel(snapshot.capture_source)}
                                    </Badge>
                                  </div>
                                  <p className="text-xs text-muted-foreground">
                                    {formatSnapshotLabel(snapshot.captured_at)}
                                  </p>
                                  <p className="text-xs text-muted-foreground">
                                    Archived by:{" "}
                                    {formatReportBindingSummary(
                                      archivedBindingNames,
                                      snapshot.archived_report_bindings.length > 1
                                        ? `${snapshot.archived_report_bindings.length} finalized reports`
                                        : "Finalized report"
                                    )}
                                  </p>
                                </div>
                                <div className="mt-auto grid grid-cols-1 gap-2 pt-1">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                      setSelectedCameraId(snapshot.camera_id)
                                      setSelectedSnapshotId(snapshot.id)
                                      setHeroDisplayMode("snapshot")
                                      setSiteMediaMessage(
                                        `Showing archived ${snapshotCameraName} evidence in the hero viewer.`
                                      )
                                      setCameraControlMessage(
                                        `The hero is showing archived saved evidence from ${snapshotCameraName}. Switch back to live feed any time from the hero controls.`
                                      )
                                    }}
                                    className="h-auto min-h-9 w-full min-w-0 justify-center whitespace-normal break-words border-primary/30 bg-primary/5 px-2 py-2 text-center text-xs leading-tight text-primary shadow-sm hover:bg-primary/10 hover:text-primary sm:text-sm"
                                  >
                                    View snapshot
                                  </Button>
                                </div>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <div>
                  <p className="font-medium text-foreground">Inspection Photos</p>
                  <p className="text-sm text-muted-foreground">
                    Uploaded report and inspection imagery remains separated from camera-derived
                    stills so provenance stays clear for audit and AI workflows.
                  </p>
                </div>
                {photos.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    FRONTEND-PLACEHOLDER: No inspection photos exist yet for this site.
                  </p>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {photos.map((photo) => (
                      <div key={photo.id} className="group relative overflow-hidden rounded-lg">
                        {/* Report photos can come from external URLs at runtime, so this view intentionally bypasses
                            next/image optimization until a narrower remote image policy is defined. */}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={photo.url || "/placeholder.svg"}
                          alt={photo.caption || "Site photo"}
                          className="aspect-video w-full object-cover transition-transform group-hover:scale-105"
                        />
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-3">
                          <p className="text-sm text-white">
                            {photo.caption || "Untitled photo"}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="reports">
          <Card>
            <CardHeader>
              <CardTitle>Report Workspace</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <input
                ref={reportUploadInputRef}
                type="file"
                accept=".pdf,application/pdf"
                multiple
                className="hidden"
                onChange={handleStagePdfUpload}
              />

              <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
                <div className="space-y-3">
                  {qrCodeImageUrl ? (
                    <Button
                      variant="outline"
                      onClick={() => setShowQrCodePanel((currentValue) => !currentValue)}
                    >
                      {showQrCodePanel ? (
                        <ChevronUp className="mr-2 h-4 w-4" />
                      ) : (
                        <ChevronDown className="mr-2 h-4 w-4" />
                      )}
                      {showQrCodePanel ? "Hide QR Code" : "Show QR Code"}
                    </Button>
                  ) : (
                    <Button variant="outline" disabled>
                      <Download className="mr-2 h-4 w-4" />
                      Show QR Code
                    </Button>
                  )}

                  {showQrCodePanel && qrCodeImageUrl && publicPortalUrl && (
                    <div className="rounded-lg border border-border bg-muted/20 p-4">
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                        <div className="space-y-2">
                          <p className="font-medium text-foreground">Public Portal QR Code</p>
                          <p className="text-sm text-muted-foreground">
                            Scan this code to open the public inspection portal for this jobsite.
                          </p>
                          <Button asChild variant="outline" size="sm">
                            <a href={`/api/sites/${siteId}/qr-code?download=1`} download>
                              <Download className="mr-2 h-4 w-4" />
                              Download QR Code Image
                            </a>
                          </Button>
                        </div>
                        <div className="mx-auto w-full max-w-[240px] rounded-lg border border-border bg-white p-4 shadow-sm">
                          {/* QR preview stays on the authenticated route instead of the image optimizer. */}
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={qrCodeImageUrl}
                            alt={`Public portal QR code for ${site?.name ?? "this jobsite"}`}
                            className="h-full w-full"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-3">
                  <Button
                    variant="outline"
                    onClick={() => reportUploadInputRef.current?.click()}
                  >
                    <Upload className="mr-2 h-4 w-4" />
                    Upload PDF
                  </Button>
                  <Button
                    onClick={() => void handleCreateReport()}
                    disabled={isPendingLifecycle || !canInitiateReports || isCreatingReport}
                  >
                    <PlusCircle className="mr-2 h-4 w-4" />
                    {isCreatingReport ? "Creating Report..." : "Create Report"}
                  </Button>
                </div>
              </div>

              {isPendingLifecycle && (
                <p className="text-sm text-muted-foreground">
                  QR preview and download become available after the jobsite is approved and activated.
                </p>
              )}

              {stagedReportUploads.length > 0 && (
                <div className="rounded-lg border border-border bg-muted/20 p-4">
                  <p className="font-medium text-foreground">Staged PDF uploads</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {stagedReportUploads.map((fileName) => (
                      <Badge key={fileName} variant="outline">
                        {fileName}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {downloadableReports.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No finalized PDF reports are available for this jobsite yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {downloadableReports.map((report) => (
                    <div
                      key={report.id}
                      className="flex items-center justify-between rounded-lg border border-border p-4"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent/10">
                          <FileText className="h-5 w-5 text-accent" />
                        </div>
                        <div>
                          <p className="font-medium text-foreground">{report.name}</p>
                          <p className="text-sm text-muted-foreground">
                            {formatDate(report.generatedAt)} | {report.size || "N/A"}
                          </p>
                        </div>
                      </div>
                      <Button asChild variant="ghost" size="sm">
                        <a href={report.fileUrl} target="_blank" rel="noreferrer">
                          <Download className="mr-2 h-4 w-4" />
                          Download
                        </a>
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="team">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5 text-accent" />
                Assigned Users
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {assignedUsers.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No users are currently assigned to this jobsite.
                </p>
              ) : (
                assignedUsers.map((assignedUser) => (
                  <div
                    key={assignedUser.id}
                    className="flex flex-col gap-2 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-medium text-foreground">{assignedUser.name}</p>
                      <p className="text-sm text-muted-foreground">{assignedUser.email}</p>
                    </div>
                    <Badge variant="outline">{formatRoleLabel(assignedUser.role)}</Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <DestructiveConfirmationModal
        open={Boolean(snapshotPendingDelete)}
        title="Delete review capture?"
        description="This removes the transient capture from the review queue and requests storage cleanup through the camera worker."
        summary={
          snapshotPendingDelete ? (
            <>
              <p className="font-medium text-foreground">
                {cameraNameById.get(snapshotPendingDelete.camera_id) ?? "Camera snapshot"}
              </p>
              <p className="mt-1 text-muted-foreground">
                {formatSnapshotLabel(snapshotPendingDelete.captured_at)}
              </p>
            </>
          ) : null
        }
        cancelLabel="Keep capture"
        confirmLabel="Delete capture"
        confirmPendingLabel="Deleting..."
        isPending={Boolean(snapshotPendingDelete && deletingSnapshotId === snapshotPendingDelete.id)}
        onCancel={() => setSnapshotPendingDelete(null)}
        onConfirm={() => {
          if (snapshotPendingDelete) {
            void handleDeleteSnapshot(snapshotPendingDelete)
          }
        }}
      />
    </div>
  )
}
