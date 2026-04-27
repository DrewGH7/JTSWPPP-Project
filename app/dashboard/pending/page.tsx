"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { CheckCircle2, Clock3, Eye, FileText, Users, Video } from "lucide-react"

import { useAuth } from "@/components/auth/auth-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { apiClient } from "@/lib/api/client"
import {
  filterCamerasForUser,
  filterSitesForUser,
} from "@/lib/auth/access"
import { hasPermission } from "@/lib/auth/permissions"
import { fetchClientApi } from "@/lib/client-fetch"
import {
  JOBSITE_ASSIGNMENT_SYNC_EVENT,
  JOBSITE_ASSIGNMENT_SYNC_STORAGE_KEY,
  parseJobsiteAssignmentSyncDetail,
  type JobsiteAssignmentSyncDetail,
} from "@/lib/jobsite-assignment-sync"
import { buildAssignTeamEntries } from "@/lib/jobsite-assign-team"
import type { Camera, SessionUser, Site, User } from "@/types"

interface PendingFinalizeDraft {
  name: string
  location: string
  owner: string
  contractorOfRecord: string
  projectManager: string
  phone: string
  startDate: string
  estimatedCompletion: string
  siteContactName: string
  siteContactPhone: string
  siteContactEmail: string
  otherSiteContact: string
  otherSiteContactPhone: string
  updesPermitNumber: string
  permitExpiration: string
  inspectedByTitle: string
  localJurisdiction: string
}

interface ApprovalPayload {
  name: string
  location: string
  project_manager: string
  phone: string
  start_date: string
  estimated_completion: string
  site_contact_name: string
  site_contact_phone: string
  site_contact_email: string
  metadata: Record<string, unknown>
  attach_camera_ids: string[]
}

const PENDING_METADATA_KEYS = {
  owner: "projectOwner",
  contractorOfRecord: "contractorOfRecord",
  otherSiteContact: "otherSiteContact",
  otherSiteContactPhone: "otherSiteContactPhone",
  updesPermitNumber: "updesPermitNumber",
  permitExpiration: "permitExpiration",
  inspectedByTitle: "inspectedByTitle",
  localJurisdiction: "localJurisdiction",
} as const

const PENDING_FIELD_LABEL_CLASS = "text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground/85"
const PENDING_FIELD_INPUT_CLASS = "text-sm text-foreground placeholder:text-muted-foreground/55"

interface ReadinessState {
  hasLocation: boolean
  hasOwner: boolean
  hasTeam: boolean
  hasCameras: boolean
  isReady: boolean
}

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

function normalizeDateInputValue(value?: string | null): string {
  if (!value) {
    return ""
  }

  const trimmed = value.trim()
  const directDateMatch = /^(\d{4}-\d{2}-\d{2})/.exec(trimmed)
  if (directDateMatch?.[1]) {
    return directDateMatch[1]
  }

  const parsed = new Date(trimmed)
  if (Number.isNaN(parsed.getTime())) {
    return ""
  }

  const year = parsed.getUTCFullYear()
  const month = String(parsed.getUTCMonth() + 1).padStart(2, "0")
  const day = String(parsed.getUTCDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

function formatProjectDate(value?: string | null): string {
  const normalizedValue = normalizeDateInputValue(value)
  if (!normalizedValue) {
    return "Not set"
  }

  const parsed = new Date(`${normalizedValue}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) {
    return normalizedValue
  }

  return parsed.toLocaleDateString()
}

function getActivationBlockers(readiness: ReadinessState | null): string[] {
  if (!readiness) {
    return []
  }

  const blockers: string[] = []

  if (!readiness.hasLocation) {
    blockers.push("add a site location")
  }
  if (!readiness.hasOwner) {
    blockers.push("set a project manager or site contact")
  }
  if (!readiness.hasTeam) {
    blockers.push("assign at least one user")
  }
  if (!readiness.hasCameras) {
    blockers.push("attach at least one camera")
  }

  return blockers
}

function buildDraft(site: Site): PendingFinalizeDraft {
  const metadata = site.metadata ?? {}

  return {
    name: site.name,
    location: site.location ?? "",
    owner: readMetadataTextValue(metadata, PENDING_METADATA_KEYS.owner),
    contractorOfRecord: readMetadataTextValue(metadata, PENDING_METADATA_KEYS.contractorOfRecord),
    projectManager: site.projectManager ?? "",
    phone: site.phone ?? "",
    startDate: normalizeDateInputValue(site.startDate),
    estimatedCompletion: normalizeDateInputValue(site.estimatedCompletion),
    siteContactName: site.siteContactName ?? "",
    siteContactPhone: normalizePhoneLikeValue(site.siteContactPhone ?? ""),
    siteContactEmail: site.siteContactEmail ?? "",
    otherSiteContact: readMetadataTextValue(metadata, PENDING_METADATA_KEYS.otherSiteContact),
    otherSiteContactPhone: normalizePhoneLikeValue(
      readMetadataTextValue(metadata, PENDING_METADATA_KEYS.otherSiteContactPhone)
    ),
    updesPermitNumber: normalizePermitValue(
      readMetadataTextValue(metadata, PENDING_METADATA_KEYS.updesPermitNumber)
    ),
    permitExpiration: normalizeDateInputValue(
      readMetadataTextValue(metadata, PENDING_METADATA_KEYS.permitExpiration)
    ),
    inspectedByTitle: readMetadataTextValue(metadata, PENDING_METADATA_KEYS.inspectedByTitle),
    localJurisdiction: readMetadataTextValue(metadata, PENDING_METADATA_KEYS.localJurisdiction),
  }
}

function normalizePhoneLikeValue(value: string): string {
  return value.replace(/[^\d-]/g, "")
}

function normalizePermitValue(value: string): string {
  return value.replace(/[^a-z0-9-]/gi, "").toUpperCase()
}

function readMetadataTextValue(
  metadata: Record<string, unknown>,
  key: string
): string {
  const value = metadata[key]
  return typeof value === "string" ? value : ""
}

function applyMetadataTextValue(
  metadata: Record<string, unknown>,
  key: string,
  value: string
) {
  const normalizedValue = value.trim()
  if (normalizedValue) {
    metadata[key] = normalizedValue
    return
  }

  delete metadata[key]
}

function buildPendingMetadata(
  currentMetadata: Record<string, unknown> | undefined,
  draft: PendingFinalizeDraft
): Record<string, unknown> {
  const metadata = { ...(currentMetadata ?? {}) }

  applyMetadataTextValue(metadata, PENDING_METADATA_KEYS.owner, draft.owner)
  applyMetadataTextValue(
    metadata,
    PENDING_METADATA_KEYS.contractorOfRecord,
    draft.contractorOfRecord
  )
  applyMetadataTextValue(
    metadata,
    PENDING_METADATA_KEYS.otherSiteContact,
    draft.otherSiteContact
  )
  applyMetadataTextValue(
    metadata,
    PENDING_METADATA_KEYS.otherSiteContactPhone,
    draft.otherSiteContactPhone
  )
  applyMetadataTextValue(
    metadata,
    PENDING_METADATA_KEYS.updesPermitNumber,
    draft.updesPermitNumber
  )
  applyMetadataTextValue(
    metadata,
    PENDING_METADATA_KEYS.permitExpiration,
    draft.permitExpiration
  )
  applyMetadataTextValue(
    metadata,
    PENDING_METADATA_KEYS.inspectedByTitle,
    draft.inspectedByTitle
  )
  applyMetadataTextValue(
    metadata,
    PENDING_METADATA_KEYS.localJurisdiction,
    draft.localJurisdiction
  )

  delete metadata.inspectedBy

  return metadata
}

async function loadPendingWorkspace(user: SessionUser) {
  const [users, allSites, allCameras] = await Promise.all([
    apiClient.users.getAll(),
    apiClient.sites.getAll(),
    apiClient.cameras.getAll(),
  ])

  const sites = filterSitesForUser(allSites, user)
  const siteIds = new Set(sites.map((site) => site.id))

  return {
    users,
    sites,
    cameras: filterCamerasForUser(allCameras, user).filter((camera) =>
      siteIds.has(camera.siteId)
    ),
  }
}

function getQueuedSites(sites: Site[]): Site[] {
  return [...sites]
    .filter((site) => site.lifecycleStatus === "pending" || Boolean(site.needsReview))
    .sort((left, right) => {
      const leftDate = left.reviewRequestedAt ?? left.updatedAt
      const rightDate = right.reviewRequestedAt ?? right.updatedAt
      return new Date(rightDate).getTime() - new Date(leftDate).getTime()
    })
}

export default function PendingPage() {
  const { user } = useAuth()
  const searchParams = useSearchParams()

  const [isLoading, setIsLoading] = useState(true)
  const [isMutating, setIsMutating] = useState(false)
  const [sites, setSites] = useState<Site[]>([])
  const [users, setUsers] = useState<User[]>([])
  const [cameras, setCameras] = useState<Camera[]>([])
  const [selectedSiteId, setSelectedSiteId] = useState("")
  const [draft, setDraft] = useState<PendingFinalizeDraft | null>(null)
  const [assignedSiteUsers, setAssignedSiteUsers] = useState<User[]>([])
  const [attachCameraIds, setAttachCameraIds] = useState<string[]>([])
  const [statusMessage, setStatusMessage] = useState("")

  const canViewPending = Boolean(user && hasPermission(user.role, "view_pending_job_sites"))

  const refreshWorkspace = async () => {
    if (!user) {
      return
    }

    const nextWorkspace = await loadPendingWorkspace(user)
    setSites(nextWorkspace.sites)
    setUsers(nextWorkspace.users)
    setCameras(nextWorkspace.cameras)
  }

  useEffect(() => {
    let isMounted = true

    const run = async () => {
      if (!user || !canViewPending) {
        if (isMounted) {
          setIsLoading(false)
        }
        return
      }

      try {
        const nextWorkspace = await loadPendingWorkspace(user)
        if (!isMounted) {
          return
        }

        setSites(nextWorkspace.sites)
        setUsers(nextWorkspace.users)
        setCameras(nextWorkspace.cameras)
      } catch (error) {
        if (isMounted) {
          setStatusMessage(
            error instanceof Error ? error.message : "Unable to load pending jobsites."
          )
        }
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }

    void run()
    return () => {
      isMounted = false
    }
  }, [canViewPending, user])

  const queuedSites = useMemo(() => getQueuedSites(sites), [sites])
  const requestedSiteId = searchParams.get("site")
  const pendingSites = useMemo(
    () => queuedSites.filter((site) => site.lifecycleStatus === "pending"),
    [queuedSites]
  )
  const reviewSites = useMemo(
    () =>
      queuedSites.filter(
        (site) => site.lifecycleStatus !== "pending" && Boolean(site.needsReview)
      ),
    [queuedSites]
  )
  const selectedSite = useMemo(
    () => queuedSites.find((site) => site.id === selectedSiteId) ?? null,
    [queuedSites, selectedSiteId]
  )
  const siteById = useMemo(() => new Map(sites.map((site) => [site.id, site])), [sites])

  useEffect(() => {
    if (!queuedSites.length) {
      setSelectedSiteId("")
      return
    }

    if (requestedSiteId && queuedSites.some((site) => site.id === requestedSiteId)) {
      setSelectedSiteId(requestedSiteId)
      return
    }

    setSelectedSiteId((currentValue) =>
      queuedSites.some((site) => site.id === currentValue) ? currentValue : queuedSites[0].id
    )
  }, [queuedSites, requestedSiteId])

  const currentAssignedUsers = useMemo(() => {
    return assignedSiteUsers
  }, [assignedSiteUsers])

  const assignTeamEntries = useMemo(() => {
    if (!selectedSite || !user) {
      return []
    }

    return buildAssignTeamEntries({
      actorRole: user.role,
      selectedSiteCompanyId: selectedSite.companyId,
      directoryUsers: users,
      assignedUsers: currentAssignedUsers,
    })
  }, [currentAssignedUsers, selectedSite, user, users])
  const hasOutOfScopeAssignments = useMemo(
    () => assignTeamEntries.some((entry) => entry.notes.length > 0),
    [assignTeamEntries]
  )

  const currentSiteCameras = useMemo(() => {
    if (!selectedSite) {
      return []
    }

    return cameras.filter((camera) => camera.siteId === selectedSite.id)
  }, [cameras, selectedSite])

  const attachableCameras = useMemo(() => {
    if (!selectedSite) {
      return []
    }

    return cameras.filter((camera) => {
      if (camera.siteId === selectedSite.id) {
        return false
      }

      const sourceSite = siteById.get(camera.siteId)
      return sourceSite?.companyId === selectedSite.companyId
    })
  }, [cameras, selectedSite, siteById])

  useEffect(() => {
    if (!selectedSite) {
      setDraft(null)
      setAssignedSiteUsers([])
      setAttachCameraIds([])
      return
    }

    setDraft(buildDraft(selectedSite))
    setAttachCameraIds([])
  }, [selectedSite])

  useEffect(() => {
    let isMounted = true

    const loadAssignedUsers = async () => {
      if (!selectedSiteId) {
        if (isMounted) {
          setAssignedSiteUsers([])
        }
        return
      }

      try {
        const nextAssignedUsers = await apiClient.sites.getAssignedUsers(selectedSiteId)
        if (isMounted) {
          setAssignedSiteUsers(nextAssignedUsers)
        }
      } catch (error) {
        if (isMounted) {
          setAssignedSiteUsers([])
          setStatusMessage(
            error instanceof Error
              ? error.message
              : "Unable to load current jobsite assignments."
          )
        }
      }
    }

    void loadAssignedUsers()

    return () => {
      isMounted = false
    }
  }, [selectedSiteId])

  useEffect(() => {
    if (!user || !canViewPending || !selectedSiteId) {
      return
    }

    let isMounted = true

    const refreshAssignmentState = async (siteId: string) => {
      try {
        const [nextWorkspace, nextAssignedUsers] = await Promise.all([
          loadPendingWorkspace(user),
          apiClient.sites.getAssignedUsers(siteId),
        ])

        if (!isMounted) {
          return
        }

        setSites(nextWorkspace.sites)
        setUsers(nextWorkspace.users)
        setCameras(nextWorkspace.cameras)
        setAssignedSiteUsers(nextAssignedUsers)
      } catch {
        // Best-effort sync only. The normal page refresh path remains available.
      }
    }

    const handleCustomSync = (event: Event) => {
      const detail = (event as CustomEvent<JobsiteAssignmentSyncDetail>).detail
      if (!detail?.siteId || detail.siteId !== selectedSiteId) {
        return
      }

      void refreshAssignmentState(detail.siteId)
    }

    const handleStorageSync = (event: StorageEvent) => {
      if (event.key !== JOBSITE_ASSIGNMENT_SYNC_STORAGE_KEY) {
        return
      }

      const detail = parseJobsiteAssignmentSyncDetail(event.newValue)
      if (!detail || detail.siteId !== selectedSiteId) {
        return
      }

      void refreshAssignmentState(detail.siteId)
    }

    const handleFocusSync = () => {
      void refreshAssignmentState(selectedSiteId)
    }

    const handleVisibilitySync = () => {
      if (document.visibilityState === "visible") {
        void refreshAssignmentState(selectedSiteId)
      }
    }

    window.addEventListener(
      JOBSITE_ASSIGNMENT_SYNC_EVENT,
      handleCustomSync as EventListener
    )
    window.addEventListener("storage", handleStorageSync)
    window.addEventListener("focus", handleFocusSync)
    document.addEventListener("visibilitychange", handleVisibilitySync)

    return () => {
      isMounted = false
      window.removeEventListener(
        JOBSITE_ASSIGNMENT_SYNC_EVENT,
        handleCustomSync as EventListener
      )
      window.removeEventListener("storage", handleStorageSync)
      window.removeEventListener("focus", handleFocusSync)
      document.removeEventListener("visibilitychange", handleVisibilitySync)
    }
  }, [canViewPending, selectedSiteId, user])

  const readiness = useMemo(() => {
    if (!selectedSite || !draft) {
      return null
    }

    const hasLocation = Boolean(draft.location.trim())
    const hasOwner = Boolean(draft.projectManager.trim() || draft.siteContactName.trim())
    const hasTeam = currentAssignedUsers.length > 0
    const hasCameras = currentSiteCameras.length + attachCameraIds.length > 0

    return {
      hasLocation,
      hasOwner,
      hasTeam,
      hasCameras,
      isReady: hasLocation && hasOwner && hasTeam && hasCameras,
    }
  }, [
    attachCameraIds.length,
    currentSiteCameras.length,
    currentAssignedUsers.length,
    draft,
    selectedSite,
  ])
  const activationBlockers = useMemo(() => getActivationBlockers(readiness), [readiness])

  const stagedPdfNames = useMemo(() => {
    if (!selectedSite?.metadata || !("stagedPdfNames" in selectedSite.metadata)) {
      return []
    }

    const value = selectedSite.metadata.stagedPdfNames
    return Array.isArray(value) ? value.map((entry) => entry?.toString()).filter(Boolean) : []
  }, [selectedSite])

  const handleDraftChange = (key: keyof PendingFinalizeDraft, value: string) => {
    setDraft((currentValue) => (currentValue ? { ...currentValue, [key]: value } : currentValue))
  }

  const toggleAttachCamera = (cameraId: string, checked: boolean) => {
    setAttachCameraIds((currentValue) =>
      checked
        ? Array.from(new Set([...currentValue, cameraId]))
        : currentValue.filter((id) => id !== cameraId)
    )
  }

  const buildApprovalPayload = (): ApprovalPayload | null => {
    if (!selectedSite || !draft) {
      return null
    }

    const metadata = buildPendingMetadata(selectedSite.metadata, draft)

    return {
      name: draft.name.trim(),
      location: draft.location.trim(),
      project_manager: draft.projectManager.trim(),
      phone: draft.phone.trim(),
      start_date: draft.startDate,
      estimated_completion: draft.estimatedCompletion,
      site_contact_name: draft.siteContactName.trim(),
      site_contact_phone: draft.siteContactPhone.trim(),
      site_contact_email: draft.siteContactEmail.trim(),
      metadata,
      attach_camera_ids: attachCameraIds,
    }
  }

  const handleSaveDraft = async () => {
    if (!selectedSite || !draft) {
      return
    }

    setIsMutating(true)
    setStatusMessage("")

    try {
      const metadata = buildPendingMetadata(selectedSite.metadata, draft)

      await fetchClientApi<Site>(`/api/sites/${selectedSite.id}`, {
        method: "PUT",
        body: JSON.stringify({
          name: draft.name.trim(),
          location: draft.location.trim() || null,
          project_manager: draft.projectManager.trim() || null,
          phone: draft.phone.trim() || null,
          start_date: draft.startDate || null,
          estimated_completion: draft.estimatedCompletion || null,
          site_contact_name: draft.siteContactName.trim() || null,
          site_contact_phone: draft.siteContactPhone.trim() || null,
          site_contact_email: draft.siteContactEmail.trim() || null,
          metadata,
        }),
      })

      await refreshWorkspace()
      setStatusMessage("Pending jobsite details saved.")
    } catch (error) {
      setStatusMessage(
        error instanceof Error ? error.message : "Unable to save pending jobsite details."
      )
    } finally {
      setIsMutating(false)
    }
  }

  const handleApproveSite = async () => {
    if (!selectedSite || !draft) {
      return
    }

    if (selectedSite.lifecycleStatus === "pending" && !readiness?.isReady) {
      setStatusMessage(
        activationBlockers.length > 0
          ? `Activation blocked. ${activationBlockers.join(", ")} before approving this jobsite.`
          : "Complete the activation checklist before approving this jobsite."
      )
      return
    }

    const payload = buildApprovalPayload()
    if (!payload) {
      return
    }

    setIsMutating(true)
    setStatusMessage("")

    try {
      await fetchClientApi<Site>(`/api/sites/${selectedSite.id}/approve`, {
        method: "POST",
        body: JSON.stringify(payload),
      })
      await refreshWorkspace()
      setStatusMessage(
        selectedSite.lifecycleStatus === "pending"
          ? "Jobsite finalized and activated."
          : "Contractor changes reviewed and approved."
      )
    } catch (error) {
      setStatusMessage(
        error instanceof Error ? error.message : "Unable to finalize the pending jobsite."
      )
    } finally {
      setIsMutating(false)
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-foreground">Pending</h1>
        <p className="text-muted-foreground">Loading pending jobsites...</p>
      </div>
    )
  }

  if (!canViewPending) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold text-foreground">Pending</h1>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">
              Only admins and super admins can access the pending queue.
            </p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <div>
          <h1 className="text-2xl font-bold text-foreground">Pending</h1>
          <p className="text-muted-foreground">
            Finalize contractor intake details, connect personnel and cameras, and then activate
            the monitoring site.
          </p>
        </div>
      </div>

      {statusMessage && (
        <p className="rounded-md border border-border bg-muted/50 px-3 py-2 text-sm text-foreground">
          {statusMessage}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardContent className="flex items-center gap-3 p-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-warning/10">
              <Clock3 className="h-5 w-5 text-warning" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">{pendingSites.length}</p>
              <p className="text-sm text-muted-foreground">Awaiting activation</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-accent/10">
              <Eye className="h-5 w-5 text-accent" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">{reviewSites.length}</p>
              <p className="text-sm text-muted-foreground">Active jobsites needing review</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Approval Queue</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {queuedSites.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No jobsites are currently waiting on approval or review.
              </p>
            ) : (
              queuedSites.map((site) => {
                const isSelected = site.id === selectedSiteId

                return (
                  <button
                    key={site.id}
                    type="button"
                    onClick={() => setSelectedSiteId(site.id)}
                    className={`w-full rounded-lg border p-4 text-left transition-colors ${
                      isSelected
                        ? "border-accent bg-accent/5"
                        : "border-border hover:border-accent/50 hover:bg-muted/40"
                    }`}
                  >
                    <div className="flex flex-col gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium text-foreground">{site.name}</p>
                        <Badge variant="outline">
                          {site.lifecycleStatus === "pending" ? "Pending approval" : "Needs review"}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        Updated {formatDate(site.reviewRequestedAt ?? site.updatedAt)}
                      </p>
                      <div className="grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
                        <div>
                          <span className="font-medium text-foreground">Start:</span>{" "}
                          {formatProjectDate(site.startDate)}
                        </div>
                        <div>
                          <span className="font-medium text-foreground">Estimated completion:</span>{" "}
                          {formatProjectDate(site.estimatedCompletion)}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button asChild variant="outline" size="sm">
                          <Link href={`/dashboard/jobsites/${site.id}`}>Open Jobsite</Link>
                        </Button>
                        {isSelected && (
                          <Badge className="bg-accent/10 text-accent">Workspace selected</Badge>
                        )}
                      </div>
                    </div>
                  </button>
                )
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              {selectedSite?.lifecycleStatus === "pending"
                ? "Pending Activation Workspace"
                : "Contractor Review Workspace"}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {!selectedSite || !draft ? (
              <p className="text-sm text-muted-foreground">
                Select a jobsite from the queue to finalize its setup.
              </p>
            ) : (
              <>
                <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/20 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-lg font-semibold text-foreground">{selectedSite.name}</p>
                    <Badge variant="outline">
                      {selectedSite.lifecycleStatus === "pending"
                        ? "Pending activation"
                        : "Review changes"}
                    </Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Submitted {formatDate(selectedSite.createdAt)}. Last activity{" "}
                    {formatDate(selectedSite.reviewRequestedAt ?? selectedSite.updatedAt)}.
                  </p>
                  <div className="grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
                    <div>
                      <span className="font-medium text-foreground">Start date:</span>{" "}
                      {formatProjectDate(selectedSite.startDate)}
                    </div>
                    <div>
                      <span className="font-medium text-foreground">Estimated completion:</span>{" "}
                      {formatProjectDate(selectedSite.estimatedCompletion)}
                    </div>
                  </div>
                  {stagedPdfNames.length > 0 && (
                    <div className="rounded-md border border-border bg-background/80 p-3">
                      <div className="mb-2 flex items-center gap-2 text-sm font-medium text-foreground">
                        <FileText className="h-4 w-4 text-accent" />
                        Submitted supporting PDFs
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {stagedPdfNames.map((fileName) => (
                          <Badge key={fileName} variant="outline">
                            {fileName}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {selectedSite.lifecycleStatus === "pending" && readiness && (
                  <div className="grid gap-3 md:grid-cols-2">
                    <Card
                      className={
                        readiness.hasLocation
                          ? "border-2 border-success/35 bg-success/5"
                          : "border-2 border-warning/35 bg-warning/5"
                      }
                    >
                      <CardContent className="flex items-center gap-3 p-4">
                        <CheckCircle2 className="h-5 w-5 text-success" />
                        <div>
                          <p className="font-medium text-foreground">Location captured</p>
                          <p className="text-sm text-muted-foreground">
                            {readiness.hasLocation
                              ? "Ready for activation"
                              : "Add a site location"}
                          </p>
                        </div>
                      </CardContent>
                    </Card>
                    <Card
                      className={
                        readiness.hasOwner
                          ? "border-2 border-success/35 bg-success/5"
                          : "border-2 border-warning/35 bg-warning/5"
                      }
                    >
                      <CardContent className="flex items-center gap-3 p-4">
                        <Users className="h-5 w-5 text-accent" />
                        <div>
                          <p className="font-medium text-foreground">Primary contact set</p>
                          <p className="text-sm text-muted-foreground">
                            {readiness.hasOwner
                              ? "Project manager or contact is present"
                              : "Add a manager or site contact"}
                          </p>
                        </div>
                      </CardContent>
                    </Card>
                    <Card
                      className={
                        readiness.hasTeam
                          ? "border-2 border-success/35 bg-success/5"
                          : "border-2 border-warning/35 bg-warning/5"
                      }
                    >
                      <CardContent className="flex items-center gap-3 p-4">
                        <Users className="h-5 w-5 text-success" />
                        <div>
                          <p className="font-medium text-foreground">Personnel assigned</p>
                          <p className="text-sm text-muted-foreground">
                            {readiness.hasTeam
                              ? "Site team is connected"
                              : "Assign at least one user"}
                          </p>
                        </div>
                      </CardContent>
                    </Card>
                    <Card
                      className={
                        readiness.hasCameras
                          ? "border-2 border-success/35 bg-success/5"
                          : "border-2 border-warning/35 bg-warning/5"
                      }
                    >
                      <CardContent className="flex items-center gap-3 p-4">
                        <Video className="h-5 w-5 text-success" />
                        <div>
                          <p className="font-medium text-foreground">Camera coverage ready</p>
                          <p className="text-sm text-muted-foreground">
                            {readiness.hasCameras
                              ? "Monitoring hardware is connected"
                              : "Attach at least one camera"}
                          </p>
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                )}

                <div className="grid gap-6 xl:grid-cols-2">
                  <div className="rounded-xl border border-border/70 bg-muted/10 p-5">
                    <div className="mb-5">
                      <p className="text-sm font-semibold text-foreground">Project Details</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Core project identity, ownership, and schedule information used during
                        activation.
                      </p>
                    </div>
                    <div className="space-y-5">
                      <div className="rounded-lg border border-border/60 bg-background/60 p-4">
                        <div className="grid gap-4">
                          <div className="space-y-2">
                            <Label className={PENDING_FIELD_LABEL_CLASS} htmlFor="pending-name">Project Name</Label>
                            <Input
                              className={PENDING_FIELD_INPUT_CLASS}
                              id="pending-name"
                              value={draft.name}
                              onChange={(event) => handleDraftChange("name", event.target.value)}
                            />
                          </div>
                          <div className="space-y-2">
                            <Label className={PENDING_FIELD_LABEL_CLASS} htmlFor="pending-location">Location</Label>
                            <Input
                              className={PENDING_FIELD_INPUT_CLASS}
                              id="pending-location"
                              value={draft.location}
                              onChange={(event) => handleDraftChange("location", event.target.value)}
                              placeholder="Street address or project location"
                            />
                          </div>
                        </div>
                      </div>
                      <div className="rounded-lg border border-border/60 bg-background/60 p-4">
                        <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground/80">
                          Ownership And Oversight
                        </p>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div className="space-y-2">
                            <Label className={PENDING_FIELD_LABEL_CLASS} htmlFor="pending-owner">Owner</Label>
                            <Input
                              className={PENDING_FIELD_INPUT_CLASS}
                              id="pending-owner"
                              value={draft.owner}
                              onChange={(event) => handleDraftChange("owner", event.target.value)}
                              placeholder="Project owner"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label className={PENDING_FIELD_LABEL_CLASS} htmlFor="pending-contractor-of-record">Contractor</Label>
                            <Input
                              className={PENDING_FIELD_INPUT_CLASS}
                              id="pending-contractor-of-record"
                              value={draft.contractorOfRecord}
                              onChange={(event) =>
                                handleDraftChange("contractorOfRecord", event.target.value)
                              }
                              placeholder="Contractor of record"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label className={PENDING_FIELD_LABEL_CLASS} htmlFor="pending-project-manager">Project Manager</Label>
                            <Input
                              className={PENDING_FIELD_INPUT_CLASS}
                              id="pending-project-manager"
                              value={draft.projectManager}
                              onChange={(event) =>
                                handleDraftChange("projectManager", event.target.value)
                              }
                              placeholder="Primary project lead"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label className={PENDING_FIELD_LABEL_CLASS} htmlFor="pending-phone">Project Phone</Label>
                            <Input
                              className={PENDING_FIELD_INPUT_CLASS}
                              id="pending-phone"
                              inputMode="numeric"
                              pattern="[0-9-]*"
                              value={draft.phone}
                              onChange={(event) =>
                                handleDraftChange("phone", normalizePhoneLikeValue(event.target.value))
                              }
                              placeholder="Office or field phone"
                            />
                          </div>
                        </div>
                      </div>
                      <div className="rounded-lg border border-border/60 bg-background/60 p-4">
                        <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground/80">
                          Schedule
                        </p>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div className="space-y-2">
                            <Label className={PENDING_FIELD_LABEL_CLASS} htmlFor="pending-start-date">Start Date</Label>
                            <Input
                              className={PENDING_FIELD_INPUT_CLASS}
                              id="pending-start-date"
                              type="date"
                              value={draft.startDate}
                              onChange={(event) => handleDraftChange("startDate", event.target.value)}
                            />
                          </div>
                          <div className="space-y-2">
                            <Label className={PENDING_FIELD_LABEL_CLASS} htmlFor="pending-estimated-completion">
                              Estimated Completion
                            </Label>
                            <Input
                              className={PENDING_FIELD_INPUT_CLASS}
                              id="pending-estimated-completion"
                              type="date"
                              value={draft.estimatedCompletion}
                              onChange={(event) =>
                                handleDraftChange("estimatedCompletion", event.target.value)
                              }
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-border/70 bg-muted/10 p-5">
                    <div className="mb-5">
                      <p className="text-sm font-semibold text-foreground">Contacts And Permit Data</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Field contacts, permit details, and local jurisdiction information for the
                        pending activation review.
                      </p>
                    </div>
                    <div className="space-y-5">
                      <div className="rounded-lg border border-border/60 bg-background/60 p-4">
                        <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground/80">
                          Primary Contact
                        </p>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div className="space-y-2">
                            <Label className={PENDING_FIELD_LABEL_CLASS} htmlFor="pending-site-contact-name">Site Contact</Label>
                            <Input
                              className={PENDING_FIELD_INPUT_CLASS}
                              id="pending-site-contact-name"
                              value={draft.siteContactName}
                              onChange={(event) =>
                                handleDraftChange("siteContactName", event.target.value)
                              }
                              placeholder="Optional primary field contact"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label className={PENDING_FIELD_LABEL_CLASS} htmlFor="pending-site-contact-phone">Site Contact Phone Number</Label>
                            <Input
                              className={PENDING_FIELD_INPUT_CLASS}
                              id="pending-site-contact-phone"
                              inputMode="numeric"
                              pattern="[0-9-]*"
                              value={draft.siteContactPhone}
                              onChange={(event) =>
                                handleDraftChange(
                                  "siteContactPhone",
                                  normalizePhoneLikeValue(event.target.value)
                                )
                              }
                              placeholder="Optional"
                            />
                          </div>
                          <div className="space-y-2 sm:col-span-2">
                            <Label className={PENDING_FIELD_LABEL_CLASS} htmlFor="pending-site-contact-email">Site Contact Email</Label>
                            <Input
                              className={PENDING_FIELD_INPUT_CLASS}
                              id="pending-site-contact-email"
                              type="email"
                              value={draft.siteContactEmail}
                              onChange={(event) =>
                                handleDraftChange("siteContactEmail", event.target.value)
                              }
                              placeholder="Optional"
                            />
                          </div>
                        </div>
                      </div>
                      <div className="rounded-lg border border-border/60 bg-background/60 p-4">
                        <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground/80">
                          Secondary Contact
                        </p>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div className="space-y-2">
                            <Label className={PENDING_FIELD_LABEL_CLASS} htmlFor="pending-other-site-contact">Other Site Contact</Label>
                            <Input
                              className={PENDING_FIELD_INPUT_CLASS}
                              id="pending-other-site-contact"
                              value={draft.otherSiteContact}
                              onChange={(event) =>
                                handleDraftChange("otherSiteContact", event.target.value)
                              }
                              placeholder="Secondary field contact"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label className={PENDING_FIELD_LABEL_CLASS} htmlFor="pending-other-site-contact-phone">
                              Other Site Contact Phone Number
                            </Label>
                            <Input
                              className={PENDING_FIELD_INPUT_CLASS}
                              id="pending-other-site-contact-phone"
                              inputMode="numeric"
                              pattern="[0-9-]*"
                              value={draft.otherSiteContactPhone}
                              onChange={(event) =>
                                handleDraftChange(
                                  "otherSiteContactPhone",
                                  normalizePhoneLikeValue(event.target.value)
                                )
                              }
                              placeholder="Optional"
                            />
                          </div>
                        </div>
                      </div>
                      <div className="rounded-lg border border-border/60 bg-background/60 p-4">
                        <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground/80">
                          Permit And Jurisdiction
                        </p>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div className="space-y-2">
                            <Label className={PENDING_FIELD_LABEL_CLASS} htmlFor="pending-updes-permit-number">UPDES Permit #</Label>
                            <Input
                              className={PENDING_FIELD_INPUT_CLASS}
                              id="pending-updes-permit-number"
                              value={draft.updesPermitNumber}
                              onChange={(event) =>
                                handleDraftChange(
                                  "updesPermitNumber",
                                  normalizePermitValue(event.target.value)
                                )
                              }
                              placeholder="Alpha-numeric permit"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label className={PENDING_FIELD_LABEL_CLASS} htmlFor="pending-permit-expiration">Expiration</Label>
                            <Input
                              className={PENDING_FIELD_INPUT_CLASS}
                              id="pending-permit-expiration"
                              type="date"
                              value={draft.permitExpiration}
                              onChange={(event) =>
                                handleDraftChange("permitExpiration", event.target.value)
                              }
                            />
                          </div>
                          <div className="space-y-2">
                            <Label className={PENDING_FIELD_LABEL_CLASS} htmlFor="pending-inspected-by-title">Title</Label>
                            <Input
                              className={PENDING_FIELD_INPUT_CLASS}
                              id="pending-inspected-by-title"
                              value={draft.inspectedByTitle}
                              onChange={(event) =>
                                handleDraftChange("inspectedByTitle", event.target.value)
                              }
                              placeholder="Role or title"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label className={PENDING_FIELD_LABEL_CLASS} htmlFor="pending-local-jurisdiction">Local Jurisdiction</Label>
                            <Input
                              className={PENDING_FIELD_INPUT_CLASS}
                              id="pending-local-jurisdiction"
                              value={draft.localJurisdiction}
                              onChange={(event) =>
                                handleDraftChange("localJurisdiction", event.target.value)
                              }
                              placeholder="Local jurisdiction"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid gap-6 lg:grid-cols-2">
                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0">
                      <CardTitle>Assign Team</CardTitle>
                      <Button asChild variant="outline" size="sm">
                        <Link href="/dashboard/management?tab=users">Open User Assignments</Link>
                      </Button>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="rounded-md border border-border bg-muted/30 p-3">
                        <p className="text-sm font-medium text-foreground">
                          This list mirrors the current backend jobsite assignments
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          Use Management -&gt; Users -&gt; Assign User to Jobsite to change who is
                          attached before activation. Checked boxes mean the assignment already
                          exists.
                        </p>
                      </div>

                      {hasOutOfScopeAssignments && (
                        <div className="rounded-md border border-border bg-muted/30 p-3">
                          <p className="text-sm font-medium text-foreground">
                            Explicit assignments stay visible here
                          </p>
                          <p className="mt-1 text-sm text-muted-foreground">
                            Pending now keeps already-assigned users in view even when they fall
                            outside the default company or role filter for this list.
                          </p>
                        </div>
                      )}

                      {assignTeamEntries.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                          No assignable users are available for this company.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {assignTeamEntries.map((entry) => {
                            const checked = entry.isAssigned
                            return (
                              <label
                                key={entry.user.id}
                                className={`flex items-start gap-3 rounded-lg border p-3 ${
                                  checked
                                    ? "border-primary/40 bg-primary/5"
                                    : "border-border bg-background"
                                }`}
                              >
                                <Checkbox checked={checked} disabled />
                                <div>
                                  <p className="font-medium text-foreground">{entry.user.name}</p>
                                  <p className="text-sm text-muted-foreground">
                                    {entry.user.role.replaceAll("_", " ")} | {entry.user.email}
                                  </p>
                                  {entry.notes.length > 0 ? (
                                    <p className="text-xs text-muted-foreground">
                                      {entry.notes.join(" | ")}
                                    </p>
                                  ) : null}
                                </div>
                              </label>
                            )
                          })}
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0">
                      <CardTitle>Connect Cameras</CardTitle>
                      {selectedSite && (
                        <Button asChild variant="outline" size="sm">
                          <Link
                            href={`/dashboard/management?tab=cameras&site=${selectedSite.id}#create-camera`}
                          >
                            Create Camera
                          </Link>
                        </Button>
                      )}
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="rounded-md border border-border bg-muted/30 p-3">
                        <p className="text-sm font-medium text-foreground">
                          Currently attached cameras
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {currentSiteCameras.length > 0
                            ? currentSiteCameras.map((camera) => camera.name).join(", ")
                            : "No cameras are currently attached to this jobsite."}
                        </p>
                      </div>

                      {attachableCameras.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                          No same-company cameras are available to reassign from the current
                          workspace.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {attachableCameras.map((camera) => {
                            const sourceSiteName =
                              siteById.get(camera.siteId)?.name ?? "Unknown source jobsite"
                            const checked = attachCameraIds.includes(camera.id)

                            return (
                              <label
                                key={camera.id}
                                className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3"
                              >
                                <Checkbox
                                  checked={checked}
                                  onCheckedChange={(value) =>
                                    toggleAttachCamera(camera.id, value === true)
                                  }
                                />
                                <div>
                                  <p className="font-medium text-foreground">{camera.name}</p>
                                  <p className="text-sm text-muted-foreground">
                                    Reassign from {sourceSiteName}
                                  </p>
                                </div>
                              </label>
                            )
                          })}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>

                <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row">
                  <Button
                    variant="outline"
                    disabled={isMutating}
                    onClick={() => void handleSaveDraft()}
                  >
                    {isMutating ? "Saving..." : "Save Draft Details"}
                  </Button>
                  <Button disabled={isMutating} onClick={() => void handleApproveSite()}>
                    {isMutating
                      ? "Processing..."
                      : selectedSite.lifecycleStatus === "pending"
                        ? "Approve and Activate Jobsite"
                        : "Approve Contractor Updates"}
                  </Button>
                </div>
                {selectedSite.lifecycleStatus === "pending" && activationBlockers.length > 0 && (
                  <p className="text-sm text-warning">
                    Activation is currently blocked. {activationBlockers.join(", ")}.
                  </p>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
