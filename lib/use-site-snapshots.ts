"use client"

import { useCallback, useEffect, useMemo, useState } from "react"

import { shouldIncludeSnapshotInGallery } from "@/lib/camera-snapshot-curation"
import { fetchClientApi } from "@/lib/client-fetch"
import type {
  CameraSnapshot,
  CameraSnapshotPreview,
  SiteSnapshotSummary,
} from "@/lib/types"

interface UseSiteSnapshotsOptions {
  enabled?: boolean
  snapshotLimit?: number
  galleryLimit?: number
}

function sortSnapshotPreviewsDescending(snapshots: CameraSnapshotPreview[]): CameraSnapshotPreview[] {
  return [...snapshots].sort((left, right) => {
    const leftTimestamp = new Date(left.captured_at).getTime()
    const rightTimestamp = new Date(right.captured_at).getTime()

    return rightTimestamp - leftTimestamp
  })
}

export function getSnapshotPreviewUrl(snapshot?: CameraSnapshotPreview | null) {
  return snapshot?.preview_url || (snapshot ? `/api/snapshots/${snapshot.id}/content` : undefined)
}

export function useSiteSnapshots(siteId?: string, options?: UseSiteSnapshotsOptions) {
  const {
    enabled = true,
    snapshotLimit = 48,
    galleryLimit = 12,
  } = options ?? {}
  const [snapshots, setSnapshots] = useState<CameraSnapshotPreview[]>([])
  const [isLoadingSnapshots, setIsLoadingSnapshots] = useState(false)
  const [snapshotError, setSnapshotError] = useState("")
  const [snapshotSummary, setSnapshotSummary] = useState<SiteSnapshotSummary | null>(null)

  const refreshSnapshots = useCallback(async () => {
    if (!enabled || !siteId) {
      setSnapshots([])
      setSnapshotSummary(null)
      setSnapshotError("")
      setIsLoadingSnapshots(false)
      return []
    }

    setIsLoadingSnapshots(true)

    try {
      const searchParams = new URLSearchParams({
        recent_limit: Math.min(snapshotLimit, galleryLimit).toString(),
      })
      const summary = await fetchClientApi<SiteSnapshotSummary>(
        `/api/sites/${siteId}/snapshots/summary?${searchParams.toString()}`,
      )
      const normalizedSnapshots = sortSnapshotPreviewsDescending([
        ...summary.recent_gallery,
        ...summary.review_queue.filter(
          (snapshot) => !summary.recent_gallery.some((gallerySnapshot) => gallerySnapshot.id === snapshot.id),
        ),
        ...summary.archived_evidence.filter(
          (snapshot) =>
            !summary.recent_gallery.some((gallerySnapshot) => gallerySnapshot.id === snapshot.id) &&
            !summary.review_queue.some((queueSnapshot) => queueSnapshot.id === snapshot.id),
        ),
        ...summary.latest_by_camera.filter(
          (snapshot) =>
            !summary.recent_gallery.some((gallerySnapshot) => gallerySnapshot.id === snapshot.id) &&
            !summary.review_queue.some((queueSnapshot) => queueSnapshot.id === snapshot.id) &&
            !summary.archived_evidence.some((archivedSnapshot) => archivedSnapshot.id === snapshot.id),
        ),
      ])

      setSnapshotSummary(summary)
      setSnapshots(normalizedSnapshots)
      setSnapshotError("")

      return normalizedSnapshots
    } catch (error) {
      setSnapshotError(error instanceof Error ? error.message : "Failed to load site snapshots.")
      return []
    } finally {
      setIsLoadingSnapshots(false)
    }
  }, [enabled, galleryLimit, siteId, snapshotLimit])

  useEffect(() => {
    void refreshSnapshots()
  }, [refreshSnapshots])

  const upsertSnapshot = useCallback((snapshot: CameraSnapshot) => {
    if (!siteId || snapshot.site_id !== siteId) {
      return
    }

      const previewSnapshot: CameraSnapshotPreview = {
        ...snapshot,
        report_usage_state: "unbound",
        draft_report_bindings: [],
        archived_report_bindings: [],
        preview_url: `/api/snapshots/${snapshot.id}/content`,
      }

    setSnapshots((currentSnapshots) =>
      sortSnapshotPreviewsDescending([
        previewSnapshot,
        ...currentSnapshots.filter((currentSnapshot) => currentSnapshot.id !== snapshot.id),
      ]),
    )

    setSnapshotSummary((currentSummary) => {
      const shouldShowInGallery = shouldIncludeSnapshotInGallery(
        previewSnapshot.visibility_state,
        "curated",
      )

      if (!currentSummary) {
        return {
          site_id: snapshot.site_id,
          latest_by_camera: [previewSnapshot],
          recent_gallery: shouldShowInGallery ? [previewSnapshot] : [],
          review_queue: shouldShowInGallery ? [] : [previewSnapshot],
          archived_evidence: [],
          total_captured: 1,
          cameras_with_captured_snapshots: 1,
        }
      }

      const nextLatestByCamera = sortSnapshotPreviewsDescending([
        previewSnapshot,
        ...currentSummary.latest_by_camera.filter(
          (currentSnapshot) => currentSnapshot.camera_id !== snapshot.camera_id,
        ),
      ])

      const nextRecentGallery = shouldShowInGallery
        ? sortSnapshotPreviewsDescending([
            previewSnapshot,
            ...currentSummary.recent_gallery.filter(
              (currentSnapshot) => currentSnapshot.id !== snapshot.id,
            ),
          ]).slice(0, currentSummary.recent_gallery.length || 12)
        : currentSummary.recent_gallery.filter(
            (currentSnapshot) => currentSnapshot.id !== snapshot.id,
          )

      const nextReviewQueue = shouldShowInGallery
        ? currentSummary.review_queue.filter((currentSnapshot) => currentSnapshot.id !== snapshot.id)
        : sortSnapshotPreviewsDescending([
            previewSnapshot,
            ...currentSummary.review_queue.filter(
              (currentSnapshot) => currentSnapshot.id !== snapshot.id,
            ),
          ]).slice(0, currentSummary.review_queue.length || 12)

      const nextArchivedEvidence = currentSummary.archived_evidence.filter(
        (currentSnapshot) => currentSnapshot.id !== snapshot.id,
      )

      const snapshotAlreadyKnown =
        currentSummary.recent_gallery.some((currentSnapshot) => currentSnapshot.id === snapshot.id) ||
        currentSummary.latest_by_camera.some((currentSnapshot) => currentSnapshot.id === snapshot.id) ||
        currentSummary.review_queue.some((currentSnapshot) => currentSnapshot.id === snapshot.id) ||
        currentSummary.archived_evidence.some((currentSnapshot) => currentSnapshot.id === snapshot.id)

      const nextCamerasWithSnapshots = new Set(
        nextLatestByCamera.map((currentSnapshot) => currentSnapshot.camera_id),
      ).size

      return {
        ...currentSummary,
        latest_by_camera: nextLatestByCamera,
        recent_gallery: nextRecentGallery,
        review_queue: nextReviewQueue,
        archived_evidence: nextArchivedEvidence,
        total_captured: currentSummary.total_captured + (snapshotAlreadyKnown ? 0 : 1),
        cameras_with_captured_snapshots: nextCamerasWithSnapshots,
      }
    })
  }, [siteId])

  const removeSnapshot = useCallback((snapshotId: string) => {
    setSnapshots((currentSnapshots) =>
      currentSnapshots.filter((currentSnapshot) => currentSnapshot.id !== snapshotId),
    )

    setSnapshotSummary((currentSummary) => {
      if (!currentSummary) {
        return currentSummary
      }

      const snapshotWasKnown =
        currentSummary.latest_by_camera.some((currentSnapshot) => currentSnapshot.id === snapshotId) ||
        currentSummary.recent_gallery.some((currentSnapshot) => currentSnapshot.id === snapshotId) ||
        currentSummary.review_queue.some((currentSnapshot) => currentSnapshot.id === snapshotId) ||
        currentSummary.archived_evidence.some((currentSnapshot) => currentSnapshot.id === snapshotId)

      const nextLatestByCamera = currentSummary.latest_by_camera.filter(
        (currentSnapshot) => currentSnapshot.id !== snapshotId,
      )
      const nextRecentGallery = currentSummary.recent_gallery.filter(
        (currentSnapshot) => currentSnapshot.id !== snapshotId,
      )
      const nextReviewQueue = currentSummary.review_queue.filter(
        (currentSnapshot) => currentSnapshot.id !== snapshotId,
      )
      const nextArchivedEvidence = currentSummary.archived_evidence.filter(
        (currentSnapshot) => currentSnapshot.id !== snapshotId,
      )

      return {
        ...currentSummary,
        latest_by_camera: nextLatestByCamera,
        recent_gallery: nextRecentGallery,
        review_queue: nextReviewQueue,
        archived_evidence: nextArchivedEvidence,
        total_captured: Math.max(0, currentSummary.total_captured - (snapshotWasKnown ? 1 : 0)),
        cameras_with_captured_snapshots: new Set(
          nextLatestByCamera.map((currentSnapshot) => currentSnapshot.camera_id),
        ).size,
      }
    })
  }, [])

  const capturedSnapshots = useMemo(
    () => snapshots.filter((snapshot) => snapshot.capture_status === "captured"),
    [snapshots],
  )

  const latestSnapshotsByCameraId = useMemo(() => {
    const nextSnapshots = new Map<string, CameraSnapshotPreview>()

    for (const snapshot of snapshotSummary?.latest_by_camera ?? []) {
      nextSnapshots.set(snapshot.camera_id, snapshot)
    }

    return nextSnapshots
  }, [snapshotSummary])

  const mediaGallerySnapshots = useMemo(
    () => snapshotSummary?.recent_gallery ?? capturedSnapshots.slice(0, galleryLimit),
    [capturedSnapshots, galleryLimit, snapshotSummary],
  )

  const reviewQueueSnapshots = useMemo(
    () =>
      snapshotSummary?.review_queue ??
      capturedSnapshots
        .filter((snapshot) => snapshot.visibility_state === "transient")
        .slice(0, galleryLimit),
    [capturedSnapshots, galleryLimit, snapshotSummary],
  )

  const archivedEvidenceSnapshots = useMemo(
    () => snapshotSummary?.archived_evidence ?? [],
    [snapshotSummary],
  )

  return {
    snapshots,
    capturedSnapshots,
    latestSnapshotsByCameraId,
    mediaGallerySnapshots,
    reviewQueueSnapshots,
    archivedEvidenceSnapshots,
    snapshotSummary,
    isLoadingSnapshots,
    snapshotError,
    refreshSnapshots,
    upsertSnapshot,
    removeSnapshot,
  }
}
