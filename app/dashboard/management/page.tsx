"use client"

import { type Dispatch, type SetStateAction, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useSearchParams, useRouter } from "next/navigation"
import {
  Archive,
  ArchiveRestore,
  ArrowUpRight,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Mail,
  MapPin,
  Search,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react"

import { useAuth } from "@/components/auth/auth-provider"
import { DASHBOARD_PRIMARY_BUTTON_CLASS } from "@/components/dashboard/button-styles"
import {
  HUB_TABS_ICON_CLASS,
  HUB_TABS_LIST_BASE_CLASS,
  HUB_TABS_TRIGGER_CLASS,
} from "@/components/dashboard/hub-tab-styles"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { apiClient } from "@/lib/api/client"
import {
  canManageTargetRole,
  filterCamerasForUser,
  filterSitesForUser,
  getAssignableUserRoles,
} from "@/lib/auth/access"
import { hasPermission } from "@/lib/auth/permissions"
import { fetchClientApi } from "@/lib/client-fetch"
import {
  getCameraOperationalReadiness,
  getReadinessBadgeClass,
} from "@/lib/camera-readiness"
import { publishJobsiteAssignmentUpdate } from "@/lib/jobsite-assignment-sync"
import type {
  Camera as ManagedCamera,
  Company,
  Report,
  SessionUser,
  Site,
  User,
  UserAccountStatus,
  UserRole,
} from "@/types"

type ManagementTab = "users" | "cameras" | "jobsites"

interface InviteHelperState {
  fullName: string
  email: string
  temporaryPassword: string
  role: UserRole
}

type UserFeedbackTone = "success" | "error"

interface UserFeedbackState {
  message: string
  tone: UserFeedbackTone
}

interface UserDirectoryFeedbackState extends UserFeedbackState {
  userId: string
}

interface JobsiteDirectoryFeedbackState extends UserFeedbackState {
  siteId: string
}

interface CameraDirectoryFeedbackState extends UserFeedbackState {
  cameraId: string
}

type CameraProviderSelection = "reolink" | "generic"
type CameraSnapshotMethodSelection = "cgi" | "rtsp_frame" | "manual"
type CameraBooleanSelection = "true" | "false"

const CAMERA_CREATE_FIELD_CLASS = "space-y-2"
const CAMERA_CREATE_LABEL_CLASS = "text-sm font-semibold text-foreground"
const CAMERA_CREATE_INPUT_CLASS =
  "text-sm font-medium text-foreground placeholder:font-normal placeholder:text-muted-foreground"
const CAMERA_INVENTORY_FIELD_CLASS = "space-y-1.5"
const CAMERA_INVENTORY_LABEL_CLASS = "text-xs font-semibold uppercase tracking-wide text-muted-foreground"

const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: "Super Admin",
  admin: "Admin",
  inspector: "Inspector",
  general_contractor: "General Contractor",
}

const USER_STATUS_LABELS: Record<UserAccountStatus, string> = {
  pending: "Pending",
  active: "Active",
  disabled: "Disabled",
}

function normalizeTab(value: string | null): ManagementTab {
  if (value === "cameras" || value === "jobsites") {
    return value
  }
  return "users"
}

function normalizeAssignedSiteIds(siteIds: string[] | undefined): string[] {
  return Array.from(new Set((siteIds ?? []).map((siteId) => siteId.trim()).filter(Boolean)))
}

function splitFullName(fullName: string): { firstName: string; lastName: string } | null {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  if (parts.length < 2) {
    return null
  }
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") }
}

function buildUserCompanySelections(users: User[]): Record<string, string> {
  return Object.fromEntries(users.map((entry) => [entry.id, entry.companyId ?? ""]))
}

function getLifecycleLabel(site: Site): string {
  if (site.lifecycleStatus === "pending") {
    return "Pending"
  }
  if (site.lifecycleStatus === "archived") {
    return "Archived"
  }
  if (site.needsReview) {
    return "Needs review"
  }
  return "Active"
}

function getLifecycleClass(site: Site): string {
  if (site.lifecycleStatus === "pending") {
    return "bg-warning/10 text-warning"
  }
  if (site.lifecycleStatus === "archived") {
    return "bg-muted text-muted-foreground"
  }
  if (site.needsReview) {
    return "bg-accent/10 text-accent"
  }
  return "bg-success/10 text-success"
}

function buildInviteSubject(invite: InviteHelperState): string {
  return `JT SWPPP account access for ${invite.fullName}`
}

function buildInviteBody(invite: InviteHelperState): string {
  return [
    `Hello ${invite.fullName},`,
    "",
    "Your JT SWPPP account has been created.",
    `Role: ${ROLE_LABELS[invite.role]}`,
    `Email: ${invite.email}`,
    `Temporary password: ${invite.temporaryPassword}`,
    "",
    "Sign in from the JT SWPPP login page and update your password from Account Settings after your first sign-in.",
  ].join("\n")
}

function getUserFeedbackClass(tone: UserFeedbackTone): string {
  if (tone === "error") {
    return "border-destructive/30 bg-destructive/10 text-destructive"
  }
  return "border-success/30 bg-success/10 text-success"
}

function toCameraBooleanSelection(
  value: boolean | undefined,
  fallback: boolean
): CameraBooleanSelection {
  return (value ?? fallback) ? "true" : "false"
}

function fromCameraBooleanSelection(value: CameraBooleanSelection): boolean {
  return value === "true"
}

function formatCameraNumberDraft(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return ""
  }

  return value.toString()
}

function parseCameraNumberDraft(value: string): number | null {
  const normalized = value.trim()
  if (!normalized) {
    return null
  }

  const parsed = Number.parseInt(normalized, 10)
  return Number.isFinite(parsed) ? parsed : null
}

function useAutoDismissFeedback<T extends UserFeedbackState>(
  feedback: T | null,
  setFeedback: Dispatch<SetStateAction<T | null>>,
  timeoutMs = 8000
) {
  useEffect(() => {
    if (!feedback) {
      return
    }

    const timeoutId = window.setTimeout(() => {
      setFeedback(null)
    }, timeoutMs)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [feedback, setFeedback, timeoutMs])
}

async function loadPageData(user: SessionUser) {
  const [users, allSites, allCameras, companies] = await Promise.all([
    apiClient.users.getAll(),
    apiClient.sites.getAll(),
    apiClient.cameras.getAll(),
    apiClient.companies.getAll(),
  ])

  const sites = filterSitesForUser(allSites, user)
  const siteIds = new Set(sites.map((site) => site.id))

  return {
    users,
    sites,
    cameras: filterCamerasForUser(allCameras, user).filter((camera) =>
      siteIds.has(camera.siteId)
    ),
    companies,
  }
}

export default function ManagementPage() {
  const { user } = useAuth()
  const searchParams = useSearchParams()
  const router = useRouter()
  const requestedCameraSiteId = searchParams.get("site")

  const [activeTab, setActiveTab] = useState<ManagementTab>("users")
  const [isLoading, setIsLoading] = useState(true)
  const [isMutating, setIsMutating] = useState(false)
  const [statusMessage, setStatusMessage] = useState("")
  const [createUserFeedback, setCreateUserFeedback] = useState<UserFeedbackState | null>(null)
  const [assignUserFeedback, setAssignUserFeedback] = useState<UserFeedbackState | null>(null)
  const [removeUserFeedback, setRemoveUserFeedback] = useState<UserFeedbackState | null>(null)
  const [userDirectoryFeedback, setUserDirectoryFeedback] =
    useState<UserDirectoryFeedbackState | null>(null)
  const [jobsiteDirectoryFeedback, setJobsiteDirectoryFeedback] =
    useState<JobsiteDirectoryFeedbackState | null>(null)
  const [createCameraFeedback, setCreateCameraFeedback] = useState<UserFeedbackState | null>(null)
  const [cameraDirectoryFeedback, setCameraDirectoryFeedback] =
    useState<CameraDirectoryFeedbackState | null>(null)
  const [isCreateAccountOpen, setIsCreateAccountOpen] = useState(true)
  const [isAssignUserOpen, setIsAssignUserOpen] = useState(false)
  const [isRemoveUserOpen, setIsRemoveUserOpen] = useState(false)
  const [isCreateCameraOpen, setIsCreateCameraOpen] = useState(true)

  useAutoDismissFeedback(createUserFeedback, setCreateUserFeedback)
  useAutoDismissFeedback(assignUserFeedback, setAssignUserFeedback)
  useAutoDismissFeedback(removeUserFeedback, setRemoveUserFeedback)
  useAutoDismissFeedback(userDirectoryFeedback, setUserDirectoryFeedback)
  useAutoDismissFeedback(jobsiteDirectoryFeedback, setJobsiteDirectoryFeedback)
  useAutoDismissFeedback(createCameraFeedback, setCreateCameraFeedback)
  useAutoDismissFeedback(cameraDirectoryFeedback, setCameraDirectoryFeedback)

  const [users, setUsers] = useState<User[]>([])
  const [sites, setSites] = useState<Site[]>([])
  const [cameras, setCameras] = useState<ManagedCamera[]>([])
  const [companies, setCompanies] = useState<Company[]>([])

  const [newUserName, setNewUserName] = useState("")
  const [newUserEmail, setNewUserEmail] = useState("")
  const [newUserPassword, setNewUserPassword] = useState("")
  const [newUserRole, setNewUserRole] = useState<UserRole>("general_contractor")
  const [newUserCompanyId, setNewUserCompanyId] = useState("")
  const [lastCreatedInvite, setLastCreatedInvite] = useState<InviteHelperState | null>(null)
  const [selectedUserId, setSelectedUserId] = useState("")
  const [selectedSiteId, setSelectedSiteId] = useState("")
  const [selectedUnassignUserId, setSelectedUnassignUserId] = useState("")
  const [selectedUnassignSiteId, setSelectedUnassignSiteId] = useState("")
  const [newCameraSiteId, setNewCameraSiteId] = useState("")
  const [newCameraName, setNewCameraName] = useState("")
  const [newCameraLocation, setNewCameraLocation] = useState("")
  const [newCameraStatus, setNewCameraStatus] = useState<ManagedCamera["status"]>("online")
  const [newCameraStreamUrl, setNewCameraStreamUrl] = useState("")
  const [newCameraProviderType, setNewCameraProviderType] =
    useState<CameraProviderSelection>("reolink")
  const [newCameraNetworkHost, setNewCameraNetworkHost] = useState("")
  const [newCameraNetworkPort, setNewCameraNetworkPort] = useState("8080")
  const [newCameraLogicalChannel, setNewCameraLogicalChannel] = useState("0")
  const [newCameraSnapshotMethod, setNewCameraSnapshotMethod] =
    useState<CameraSnapshotMethodSelection>("cgi")
  const [newCameraSupportsSnapshot, setNewCameraSupportsSnapshot] =
    useState<CameraBooleanSelection>("true")
  const [newCameraSupportsPtz, setNewCameraSupportsPtz] =
    useState<CameraBooleanSelection>("false")
  const [newCameraCredentialSecretRef, setNewCameraCredentialSecretRef] = useState("")
  const [newCameraCredentialUsername, setNewCameraCredentialUsername] = useState("")
  const [newCameraCredentialPassword, setNewCameraCredentialPassword] = useState("")
  const [cameraSiteSelections, setCameraSiteSelections] = useState<Record<string, string>>({})
  const [cameraNameDrafts, setCameraNameDrafts] = useState<Record<string, string>>({})
  const [cameraLocationDrafts, setCameraLocationDrafts] = useState<Record<string, string>>({})
  const [cameraStatusDrafts, setCameraStatusDrafts] = useState<Record<string, ManagedCamera["status"]>>({})
  const [cameraStreamDrafts, setCameraStreamDrafts] = useState<Record<string, string>>({})
  const [cameraProviderTypeDrafts, setCameraProviderTypeDrafts] =
    useState<Record<string, CameraProviderSelection>>({})
  const [cameraNetworkHostDrafts, setCameraNetworkHostDrafts] = useState<Record<string, string>>({})
  const [cameraNetworkPortDrafts, setCameraNetworkPortDrafts] = useState<Record<string, string>>({})
  const [cameraLogicalChannelDrafts, setCameraLogicalChannelDrafts] =
    useState<Record<string, string>>({})
  const [cameraSnapshotMethodDrafts, setCameraSnapshotMethodDrafts] =
    useState<Record<string, CameraSnapshotMethodSelection>>({})
  const [cameraSupportsSnapshotDrafts, setCameraSupportsSnapshotDrafts] =
    useState<Record<string, CameraBooleanSelection>>({})
  const [cameraSupportsPtzDrafts, setCameraSupportsPtzDrafts] =
    useState<Record<string, CameraBooleanSelection>>({})
  const [cameraCredentialSecretRefDrafts, setCameraCredentialSecretRefDrafts] =
    useState<Record<string, string>>({})
  const [cameraCredentialUsernameDrafts, setCameraCredentialUsernameDrafts] =
    useState<Record<string, string>>({})
  const [cameraCredentialPasswordDrafts, setCameraCredentialPasswordDrafts] =
    useState<Record<string, string>>({})
  const [cameraCardOpenState, setCameraCardOpenState] = useState<Record<string, boolean>>({})
  const [userStatusSelections, setUserStatusSelections] = useState<Record<string, UserAccountStatus>>({})
  const [userCompanySelections, setUserCompanySelections] = useState<Record<string, string>>({})
  const [userSearchQuery, setUserSearchQuery] = useState("")
  const [cameraSearchQuery, setCameraSearchQuery] = useState("")
  const [jobsiteSearchQuery, setJobsiteSearchQuery] = useState("")

  const canManageUsers = Boolean(user && hasPermission(user.role, "manage_users"))
  const canCreateAdminUsers = Boolean(user && hasPermission(user.role, "create_admin_users"))
  const canManageCameras = Boolean(user && hasPermission(user.role, "manage_cameras"))
  const canManageJobsites = Boolean(user && hasPermission(user.role, "manage_job_sites"))
  const canApprovePendingJobsites = Boolean(
    user && hasPermission(user.role, "approve_pending_job_sites")
  )
  const canInitiateReports = Boolean(user && hasPermission(user.role, "initiate_inspections"))

  useEffect(() => {
    setActiveTab(normalizeTab(searchParams.get("tab")))
  }, [searchParams])

  useEffect(() => {
    if (!requestedCameraSiteId || activeTab !== "cameras") {
      return
    }

    if (!sites.some((site) => site.id === requestedCameraSiteId)) {
      return
    }

    setNewCameraSiteId(requestedCameraSiteId)
  }, [activeTab, requestedCameraSiteId, sites])

  const refreshData = async () => {
    if (!user) {
      return
    }

    const nextData = await loadPageData(user)
    setUsers(nextData.users)
    setSites(nextData.sites)
    setCameras(nextData.cameras)
    setCompanies(nextData.companies)
    setCameraSiteSelections(
      Object.fromEntries(nextData.cameras.map((camera) => [camera.id, camera.siteId]))
    )
    setCameraNameDrafts(
      Object.fromEntries(nextData.cameras.map((camera) => [camera.id, camera.name]))
    )
    setCameraLocationDrafts(
      Object.fromEntries(nextData.cameras.map((camera) => [camera.id, camera.location || ""]))
    )
    setCameraStatusDrafts(
      Object.fromEntries(nextData.cameras.map((camera) => [camera.id, camera.status]))
    )
    setCameraStreamDrafts(
      Object.fromEntries(nextData.cameras.map((camera) => [camera.id, camera.streamUrl || ""]))
    )
    setCameraProviderTypeDrafts(
      Object.fromEntries(
        nextData.cameras.map((camera) => [camera.id, camera.providerType ?? "reolink"])
      )
    )
    setCameraNetworkHostDrafts(
      Object.fromEntries(nextData.cameras.map((camera) => [camera.id, camera.networkHost ?? ""]))
    )
    setCameraNetworkPortDrafts(
      Object.fromEntries(
        nextData.cameras.map((camera) => [camera.id, formatCameraNumberDraft(camera.networkPort)])
      )
    )
    setCameraLogicalChannelDrafts(
      Object.fromEntries(
        nextData.cameras.map((camera) => [camera.id, formatCameraNumberDraft(camera.logicalChannel)])
      )
    )
    setCameraSnapshotMethodDrafts(
      Object.fromEntries(
        nextData.cameras.map((camera) => [camera.id, camera.snapshotMethod ?? "cgi"])
      )
    )
    setCameraSupportsSnapshotDrafts(
      Object.fromEntries(
        nextData.cameras.map((camera) => [
          camera.id,
          toCameraBooleanSelection(camera.supportsSnapshot, true),
        ])
      )
    )
    setCameraSupportsPtzDrafts(
      Object.fromEntries(
        nextData.cameras.map((camera) => [
          camera.id,
          toCameraBooleanSelection(camera.supportsPtz, false),
        ])
      )
    )
    setCameraCredentialSecretRefDrafts(
      Object.fromEntries(
        nextData.cameras.map((camera) => [camera.id, camera.credentialSecretRef ?? ""])
      )
    )
    setCameraCredentialUsernameDrafts(
      Object.fromEntries(nextData.cameras.map((camera) => [camera.id, ""]))
    )
    setCameraCredentialPasswordDrafts(
      Object.fromEntries(nextData.cameras.map((camera) => [camera.id, ""]))
    )
    setCameraCardOpenState((currentValue) =>
      Object.fromEntries(
        nextData.cameras.map((camera) => [camera.id, currentValue[camera.id] ?? false])
      )
    )
    setUserStatusSelections(
      Object.fromEntries(
        nextData.users.map((entry) => [entry.id, entry.accountStatus ?? "active"])
      )
    )
    setUserCompanySelections(buildUserCompanySelections(nextData.users))
    if (nextData.sites.length > 0) {
      setSelectedSiteId((currentValue) => currentValue || nextData.sites[0].id)
      setNewCameraSiteId((currentValue) => currentValue || nextData.sites[0].id)
    }
  }

  useEffect(() => {
    let isMounted = true

    const run = async () => {
      if (!user || !canManageUsers) {
        if (isMounted) {
          setIsLoading(false)
        }
        return
      }

      try {
        const nextData = await loadPageData(user)
        if (!isMounted) {
          return
        }
        setUsers(nextData.users)
        setSites(nextData.sites)
        setCameras(nextData.cameras)
        setCompanies(nextData.companies)
        setCameraSiteSelections(
          Object.fromEntries(nextData.cameras.map((camera) => [camera.id, camera.siteId]))
        )
        setCameraNameDrafts(
          Object.fromEntries(nextData.cameras.map((camera) => [camera.id, camera.name]))
        )
        setCameraLocationDrafts(
          Object.fromEntries(nextData.cameras.map((camera) => [camera.id, camera.location || ""]))
        )
        setCameraStatusDrafts(
          Object.fromEntries(nextData.cameras.map((camera) => [camera.id, camera.status]))
        )
        setCameraStreamDrafts(
          Object.fromEntries(nextData.cameras.map((camera) => [camera.id, camera.streamUrl || ""]))
        )
        setCameraProviderTypeDrafts(
          Object.fromEntries(
            nextData.cameras.map((camera) => [camera.id, camera.providerType ?? "reolink"])
          )
        )
        setCameraNetworkHostDrafts(
          Object.fromEntries(
            nextData.cameras.map((camera) => [camera.id, camera.networkHost ?? ""])
          )
        )
        setCameraNetworkPortDrafts(
          Object.fromEntries(
            nextData.cameras.map((camera) => [
              camera.id,
              formatCameraNumberDraft(camera.networkPort),
            ])
          )
        )
        setCameraLogicalChannelDrafts(
          Object.fromEntries(
            nextData.cameras.map((camera) => [
              camera.id,
              formatCameraNumberDraft(camera.logicalChannel),
            ])
          )
        )
        setCameraSnapshotMethodDrafts(
          Object.fromEntries(
            nextData.cameras.map((camera) => [camera.id, camera.snapshotMethod ?? "cgi"])
          )
        )
        setCameraSupportsSnapshotDrafts(
          Object.fromEntries(
            nextData.cameras.map((camera) => [
              camera.id,
              toCameraBooleanSelection(camera.supportsSnapshot, true),
            ])
          )
        )
        setCameraSupportsPtzDrafts(
          Object.fromEntries(
            nextData.cameras.map((camera) => [
              camera.id,
              toCameraBooleanSelection(camera.supportsPtz, false),
            ])
          )
        )
        setCameraCredentialSecretRefDrafts(
          Object.fromEntries(
            nextData.cameras.map((camera) => [camera.id, camera.credentialSecretRef ?? ""])
          )
        )
        setCameraCredentialUsernameDrafts(
          Object.fromEntries(nextData.cameras.map((camera) => [camera.id, ""]))
        )
        setCameraCredentialPasswordDrafts(
          Object.fromEntries(nextData.cameras.map((camera) => [camera.id, ""]))
        )
        setCameraCardOpenState((currentValue) =>
          Object.fromEntries(
            nextData.cameras.map((camera) => [camera.id, currentValue[camera.id] ?? false])
          )
        )
        setUserStatusSelections(
          Object.fromEntries(
            nextData.users.map((entry) => [entry.id, entry.accountStatus ?? "active"])
          )
        )
        setUserCompanySelections(buildUserCompanySelections(nextData.users))
        if (nextData.sites.length > 0) {
          setSelectedSiteId((currentValue) => currentValue || nextData.sites[0].id)
          setNewCameraSiteId((currentValue) => currentValue || nextData.sites[0].id)
        }
      } catch (error) {
        if (isMounted) {
          setStatusMessage(
            error instanceof Error ? error.message : "Unable to load management data."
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
  }, [canManageUsers, user])

  const assignableRoles = useMemo(
    () => (user ? getAssignableUserRoles(user.role) : []),
    [user]
  )

  useEffect(() => {
    if (assignableRoles.length > 0 && !assignableRoles.includes(newUserRole)) {
      setNewUserRole(assignableRoles[0])
    }
  }, [assignableRoles, newUserRole])

  useEffect(() => {
    if (user?.role !== "super_admin") {
      setNewUserCompanyId(user?.companyId ?? "")
      return
    }

    if (!newUserCompanyId && companies.length === 1) {
      setNewUserCompanyId(companies[0].id)
    }

    if (
      newUserCompanyId &&
      companies.length > 0 &&
      !companies.some((company) => company.id === newUserCompanyId)
    ) {
      setNewUserCompanyId("")
    }
  }, [companies, newUserCompanyId, user?.companyId, user?.role])

  const siteById = useMemo(() => new Map(sites.map((site) => [site.id, site])), [sites])
  const selectedCreateCameraSite = useMemo(
    () => sites.find((site) => site.id === newCameraSiteId) ?? null,
    [newCameraSiteId, sites]
  )
  const companyById = useMemo(
    () => new Map(companies.map((company) => [company.id, company])),
    [companies]
  )
  const assignableUsers = useMemo(
    () =>
      user
        ? users.filter(
            (entry) =>
              canManageTargetRole(user.role, entry.role) &&
              (entry.accountStatus ?? "active") !== "disabled"
          )
        : [],
    [user, users]
  )
  const selectedUnassignUser = useMemo(
    () => assignableUsers.find((entry) => entry.id === selectedUnassignUserId) ?? null,
    [assignableUsers, selectedUnassignUserId]
  )
  const removableSites = useMemo(
    () =>
      selectedUnassignUser
        ? normalizeAssignedSiteIds(selectedUnassignUser.assignedSiteIds)
            .map((siteId) => siteById.get(siteId))
            .filter((site): site is Site => Boolean(site))
        : [],
    [selectedUnassignUser, siteById]
  )
  useEffect(() => {
    if (!selectedUnassignUserId) {
      if (selectedUnassignSiteId) {
        setSelectedUnassignSiteId("")
      }
      return
    }

    if (!selectedUnassignUser) {
      setSelectedUnassignUserId("")
      setSelectedUnassignSiteId("")
      return
    }

    if (removableSites.length === 0) {
      if (selectedUnassignSiteId) {
        setSelectedUnassignSiteId("")
      }
      return
    }

    if (!removableSites.some((site) => site.id === selectedUnassignSiteId)) {
      setSelectedUnassignSiteId(removableSites[0].id)
    }
  }, [
    removableSites,
    selectedUnassignSiteId,
    selectedUnassignUser,
    selectedUnassignUserId,
  ])
  const filteredUsers = useMemo(() => {
    const normalizedQuery = userSearchQuery.trim().toLowerCase()
    if (!normalizedQuery) {
      return users
    }

    return users.filter(
      (entry) =>
        entry.name.toLowerCase().includes(normalizedQuery) ||
        entry.email.toLowerCase().includes(normalizedQuery)
    )
  }, [userSearchQuery, users])
  const filteredCameras = useMemo(() => {
    const normalizedQuery = cameraSearchQuery.trim().toLowerCase()
    if (!normalizedQuery) {
      return cameras
    }

    return cameras.filter((camera) => {
      const siteName = siteById.get(camera.siteId)?.name?.toLowerCase() ?? ""
      return (
        camera.name.toLowerCase().includes(normalizedQuery) ||
        siteName.includes(normalizedQuery)
      )
    })
  }, [cameraSearchQuery, cameras, siteById])
  const filteredSites = useMemo(() => {
    const normalizedQuery = jobsiteSearchQuery.trim().toLowerCase()
    if (!normalizedQuery) {
      return sites
    }

    return sites.filter(
      (site) =>
        site.name.toLowerCase().includes(normalizedQuery) ||
        site.location.toLowerCase().includes(normalizedQuery)
    )
  }, [jobsiteSearchQuery, sites])
  const assignedUserCountBySiteId = useMemo(() => {
    const counts: Record<string, number> = {}

    users.forEach((entry) => {
      normalizeAssignedSiteIds(entry.assignedSiteIds).forEach((siteId) => {
        counts[siteId] = (counts[siteId] ?? 0) + 1
      })
    })

    return counts
  }, [users])
  const inviteMailtoHref = useMemo(() => {
    if (!lastCreatedInvite) {
      return null
    }

    return `mailto:${lastCreatedInvite.email}?subject=${encodeURIComponent(
      buildInviteSubject(lastCreatedInvite)
    )}&body=${encodeURIComponent(buildInviteBody(lastCreatedInvite))}`
  }, [lastCreatedInvite])

  const getUserStatusClass = (status: UserAccountStatus): string => {
    if (status === "active") {
      return "bg-success/10 text-success"
    }
    if (status === "disabled") {
      return "bg-destructive/10 text-destructive"
    }
    return "bg-warning/10 text-warning"
  }

  const handleCreateUser = async () => {
    const parsedName = splitFullName(newUserName)
    if (!parsedName || !newUserEmail.trim() || !newUserPassword.trim()) {
      setStatusMessage("")
      setCreateUserFeedback({
        message: "Provide a full name, email, and temporary password.",
        tone: "error",
      })
      return
    }
    if (!assignableRoles.includes(newUserRole)) {
      setStatusMessage("")
      setCreateUserFeedback({
        message: "You do not have permission to create that role.",
        tone: "error",
      })
      return
    }
    if (user?.role === "super_admin" && !newUserCompanyId.trim()) {
      setStatusMessage("")
      setCreateUserFeedback({
        message: "Select a company before creating this account.",
        tone: "error",
      })
      return
    }

    setIsMutating(true)
    setStatusMessage("")
    setCreateUserFeedback(null)
    try {
      const normalizedEmail = newUserEmail.trim().toLowerCase()
      await fetchClientApi<User>("/api/users", {
        method: "POST",
        body: JSON.stringify({
          first_name: parsedName.firstName,
          last_name: parsedName.lastName,
          email: normalizedEmail,
          pass: newUserPassword,
          privilege: newUserRole,
          company_id: user?.role === "super_admin" ? newUserCompanyId : undefined,
        }),
      })
      await refreshData()
      setLastCreatedInvite({
        fullName: `${parsedName.firstName} ${parsedName.lastName}`.trim(),
        email: normalizedEmail,
        temporaryPassword: newUserPassword,
        role: newUserRole,
      })
      setNewUserName("")
      setNewUserEmail("")
      setNewUserPassword("")
      if (user?.role !== "super_admin") {
        setNewUserCompanyId("")
      }
      setCreateUserFeedback({
        message: `${ROLE_LABELS[newUserRole]} account created. Use the invite helper to send onboarding instructions.`,
        tone: "success",
      })
    } catch (error) {
      setCreateUserFeedback({
        message: error instanceof Error ? error.message : "Unable to create account.",
        tone: "error",
      })
    } finally {
      setIsMutating(false)
    }
  }

  const handleCopyInviteInstructions = async () => {
    if (!lastCreatedInvite) {
      return
    }

    if (typeof navigator === "undefined" || !navigator.clipboard) {
      setStatusMessage("")
      setCreateUserFeedback({
        message: "Clipboard access is not available in this browser.",
        tone: "error",
      })
      return
    }

    try {
      await navigator.clipboard.writeText(buildInviteBody(lastCreatedInvite))
      setStatusMessage("")
      setCreateUserFeedback({
        message: `Invite instructions copied for ${lastCreatedInvite.email}.`,
        tone: "success",
      })
    } catch (error) {
      setStatusMessage("")
      setCreateUserFeedback({
        message: error instanceof Error ? error.message : "Unable to copy invite instructions.",
        tone: "error",
      })
    }
  }

  const handleAssignUser = async () => {
    const selectedUser = users.find((entry) => entry.id === selectedUserId)
    if (!selectedUser || !selectedSiteId) {
      setStatusMessage("")
      setAssignUserFeedback({
        message: "Select both a user and a jobsite.",
        tone: "error",
      })
      return
    }

    setIsMutating(true)
    setStatusMessage("")
    setAssignUserFeedback(null)
    try {
      await fetchClientApi<User>(`/api/users/${selectedUser.id}`, {
        method: "PUT",
        body: JSON.stringify({
          sites_assigned: normalizeAssignedSiteIds([
            ...normalizeAssignedSiteIds(selectedUser.assignedSiteIds),
            selectedSiteId,
          ]),
        }),
      })
      await refreshData()
      publishJobsiteAssignmentUpdate(selectedSiteId)
      setSelectedUserId("")
      setAssignUserFeedback({
        message: "User assignment updated.",
        tone: "success",
      })
    } catch (error) {
      setAssignUserFeedback({
        message: error instanceof Error ? error.message : "Unable to update the user assignment.",
        tone: "error",
      })
    } finally {
      setIsMutating(false)
    }
  }

  const handleUnassignUser = async () => {
    const selectedUser = users.find((entry) => entry.id === selectedUnassignUserId)
    if (!selectedUser || !selectedUnassignSiteId) {
      setStatusMessage("")
      setRemoveUserFeedback({
        message: "Select both a user and a jobsite to remove.",
        tone: "error",
      })
      return
    }

    setIsMutating(true)
    setStatusMessage("")
    setRemoveUserFeedback(null)
    try {
      await fetchClientApi<User>(`/api/users/${selectedUser.id}`, {
        method: "PUT",
        body: JSON.stringify({
          sites_assigned: normalizeAssignedSiteIds(selectedUser.assignedSiteIds).filter(
            (siteId) => siteId !== selectedUnassignSiteId
          ),
        }),
      })
      await refreshData()
      publishJobsiteAssignmentUpdate(selectedUnassignSiteId)
      setSelectedUnassignUserId("")
      setRemoveUserFeedback({
        message: "User assignment removed.",
        tone: "success",
      })
    } catch (error) {
      setRemoveUserFeedback({
        message: error instanceof Error ? error.message : "Unable to remove the user assignment.",
        tone: "error",
      })
    } finally {
      setIsMutating(false)
    }
  }

  const handleUpdateUserStatus = async (targetUser: User) => {
    const nextStatus = userStatusSelections[targetUser.id]
    if (!nextStatus || nextStatus === targetUser.accountStatus) {
      return
    }

    setIsMutating(true)
    setStatusMessage("")
    setUserDirectoryFeedback(null)
    try {
      await fetchClientApi<User>(`/api/users/${targetUser.id}`, {
        method: "PUT",
        body: JSON.stringify({
          account_status: nextStatus,
        }),
      })
      await refreshData()
      setUserDirectoryFeedback({
        userId: targetUser.id,
        message: `${targetUser.name} is now ${USER_STATUS_LABELS[nextStatus].toLowerCase()}.`,
        tone: "success",
      })
    } catch (error) {
      setUserDirectoryFeedback({
        userId: targetUser.id,
        message: error instanceof Error ? error.message : "Unable to update the user status.",
        tone: "error",
      })
    } finally {
      setIsMutating(false)
    }
  }

  const handleUpdateUserCompany = async (targetUser: User) => {
    const nextCompanyId = userCompanySelections[targetUser.id]?.trim()
    if (!nextCompanyId) {
      setStatusMessage("")
      setUserDirectoryFeedback({
        userId: targetUser.id,
        message: "Select a company before updating the company assignment.",
        tone: "error",
      })
      return
    }

    if (nextCompanyId === (targetUser.companyId ?? "")) {
      return
    }

    setIsMutating(true)
    setStatusMessage("")
    setUserDirectoryFeedback(null)
    try {
      await fetchClientApi<User>(`/api/users/${targetUser.id}`, {
        method: "PUT",
        body: JSON.stringify({
          company_id: nextCompanyId,
        }),
      })
      await refreshData()
      setUserDirectoryFeedback({
        userId: targetUser.id,
        message: `${targetUser.name} was reassigned to ${companyById.get(nextCompanyId)?.name ?? "the selected company"}. Existing jobsite assignments were cleared and can now be rebuilt.`,
        tone: "success",
      })
    } catch (error) {
      setUserDirectoryFeedback({
        userId: targetUser.id,
        message: error instanceof Error ? error.message : "Unable to update the company assignment.",
        tone: "error",
      })
    } finally {
      setIsMutating(false)
    }
  }

  const handleDeleteUser = async (targetUser: User) => {
    if (!user || targetUser.id === user.id) {
      setStatusMessage("")
      setUserDirectoryFeedback({
        userId: targetUser.id,
        message: "You cannot delete your own account.",
        tone: "error",
      })
      return
    }

    if (
      typeof window !== "undefined" &&
      !window.confirm(`Delete ${targetUser.name}? This action cannot be undone.`)
    ) {
      return
    }

    setIsMutating(true)
    setStatusMessage("")
    setUserDirectoryFeedback(null)
    try {
      await fetchClientApi<{ deleted: boolean; id: string }>(`/api/users/${targetUser.id}`, {
        method: "DELETE",
      })
      await refreshData()
      setSelectedUserId((currentValue) => (currentValue === targetUser.id ? "" : currentValue))
      setSelectedUnassignUserId((currentValue) =>
        currentValue === targetUser.id ? "" : currentValue
      )
      setUserDirectoryFeedback({
        userId: targetUser.id,
        message: `${targetUser.name} was deleted.`,
        tone: "success",
      })
    } catch (error) {
      setUserDirectoryFeedback({
        userId: targetUser.id,
        message: error instanceof Error ? error.message : "Unable to delete the user.",
        tone: "error",
      })
    } finally {
      setIsMutating(false)
    }
  }

  const handleCreateCamera = async () => {
    if (!newCameraSiteId || !newCameraName.trim()) {
      setCreateCameraFeedback({
        message: "Select a jobsite and provide a camera name.",
        tone: "error",
      })
      return
    }

    const trimmedCredentialUsername = newCameraCredentialUsername.trim()
    const trimmedCredentialPassword = newCameraCredentialPassword.trim()
    const trimmedCameraName = newCameraName.trim()
    const trimmedCameraLocation = newCameraLocation.trim()
    const trimmedCameraStreamUrl = newCameraStreamUrl.trim()
    const trimmedCameraNetworkHost = newCameraNetworkHost.trim()
    const supportsSnapshot = fromCameraBooleanSelection(newCameraSupportsSnapshot)
    const shouldBootstrapInitialSnapshot =
      supportsSnapshot &&
      newCameraProviderType === "reolink" &&
      Boolean(trimmedCameraNetworkHost)
    if (
      (trimmedCredentialUsername && !trimmedCredentialPassword) ||
      (!trimmedCredentialUsername && trimmedCredentialPassword)
    ) {
      setCreateCameraFeedback({
        message: "Camera username and password must both be provided together.",
        tone: "error",
      })
      return
    }

    setIsMutating(true)
    setStatusMessage("")
    setCreateCameraFeedback(null)
    try {
      const createdCamera = await fetchClientApi<ManagedCamera>("/api/cameras", {
        method: "POST",
        body: JSON.stringify({
          site_id: newCameraSiteId,
          name: trimmedCameraName,
          location: trimmedCameraLocation || null,
          status: newCameraStatus,
          CameraLink: trimmedCameraStreamUrl,
          provider_type: newCameraProviderType,
          network_host: trimmedCameraNetworkHost || null,
          network_port: parseCameraNumberDraft(newCameraNetworkPort),
          logical_channel: parseCameraNumberDraft(newCameraLogicalChannel),
          snapshot_method: newCameraSnapshotMethod,
          supports_snapshot: supportsSnapshot,
          supports_ptz: fromCameraBooleanSelection(newCameraSupportsPtz),
          credential_secret_ref: newCameraCredentialSecretRef.trim() || null,
          credential_username: trimmedCredentialUsername || null,
          credential_password: trimmedCredentialPassword || null,
        }),
      })
      await refreshData()
      setNewCameraName("")
      setNewCameraLocation("")
      setNewCameraStatus("online")
      setNewCameraStreamUrl("")
      setNewCameraProviderType("reolink")
      setNewCameraNetworkHost("")
      setNewCameraNetworkPort("8080")
      setNewCameraLogicalChannel("0")
      setNewCameraSnapshotMethod("cgi")
      setNewCameraSupportsSnapshot("true")
      setNewCameraSupportsPtz("false")
      setNewCameraCredentialSecretRef("")
      setNewCameraCredentialUsername("")
      setNewCameraCredentialPassword("")
      setCameraCardOpenState((currentValue) => ({
        ...currentValue,
        [createdCamera.id]: true,
      }))

      if (shouldBootstrapInitialSnapshot) {
        setCreateCameraFeedback({
          message: `${createdCamera.name} created. Capturing initial snapshot...`,
          tone: "success",
        })

        try {
          await fetchClientApi(`/api/cameras/${createdCamera.id}/snapshot`, {
            method: "POST",
            body: JSON.stringify({ capture_source: "manual" }),
          })
          await refreshData()
          setCreateCameraFeedback({
            message: `${createdCamera.name} created. Initial snapshot captured and added to the jobsite gallery.`,
            tone: "success",
          })
        } catch (error) {
          await refreshData()
          setCreateCameraFeedback({
            message:
              error instanceof Error
                ? `${createdCamera.name} created, but the initial snapshot failed: ${error.message}`
                : `${createdCamera.name} created, but the initial snapshot failed.`,
            tone: "error",
          })
        }
      } else {
        setCreateCameraFeedback({
          message:
            `${createdCamera.name} created. Initial snapshot bootstrap was skipped because snapshot capture is not fully configured.`,
          tone: "success",
        })
      }
    } catch (error) {
      setCreateCameraFeedback({
        message: error instanceof Error ? error.message : "Unable to create camera.",
        tone: "error",
      })
    } finally {
      setIsMutating(false)
    }
  }

  const cameraHasUnsavedChanges = (camera: ManagedCamera): boolean => {
    const draftedName = (cameraNameDrafts[camera.id] ?? camera.name).trim()
    const draftedLocation = (cameraLocationDrafts[camera.id] ?? camera.location ?? "").trim()
    const draftedStreamUrl = (cameraStreamDrafts[camera.id] ?? camera.streamUrl ?? "").trim()
    const draftedStatus = cameraStatusDrafts[camera.id] ?? camera.status
    const draftedSiteId = cameraSiteSelections[camera.id] ?? camera.siteId
    const draftedProviderType = cameraProviderTypeDrafts[camera.id] ?? camera.providerType ?? "reolink"
    const draftedNetworkHost = (cameraNetworkHostDrafts[camera.id] ?? camera.networkHost ?? "").trim()
    const draftedNetworkPort = (cameraNetworkPortDrafts[camera.id] ?? formatCameraNumberDraft(camera.networkPort)).trim()
    const draftedLogicalChannel = (cameraLogicalChannelDrafts[camera.id] ?? formatCameraNumberDraft(camera.logicalChannel)).trim()
    const draftedSnapshotMethod =
      cameraSnapshotMethodDrafts[camera.id] ?? camera.snapshotMethod ?? "cgi"
    const draftedSupportsSnapshot =
      cameraSupportsSnapshotDrafts[camera.id] ??
      toCameraBooleanSelection(camera.supportsSnapshot, true)
    const draftedSupportsPtz =
      cameraSupportsPtzDrafts[camera.id] ??
      toCameraBooleanSelection(camera.supportsPtz, false)
    const draftedCredentialSecretRef = (
      cameraCredentialSecretRefDrafts[camera.id] ?? camera.credentialSecretRef ?? ""
    ).trim()
    const draftedCredentialUsername = (cameraCredentialUsernameDrafts[camera.id] ?? "").trim()
    const draftedCredentialPassword = (cameraCredentialPasswordDrafts[camera.id] ?? "").trim()

    return (
      draftedName !== camera.name ||
      draftedLocation !== (camera.location ?? "").trim() ||
      draftedStreamUrl !== (camera.streamUrl ?? "").trim() ||
      draftedStatus !== camera.status ||
      draftedSiteId !== camera.siteId ||
      draftedProviderType !== (camera.providerType ?? "reolink") ||
      draftedNetworkHost !== (camera.networkHost ?? "").trim() ||
      draftedNetworkPort !== formatCameraNumberDraft(camera.networkPort) ||
      draftedLogicalChannel !== formatCameraNumberDraft(camera.logicalChannel) ||
      draftedSnapshotMethod !== (camera.snapshotMethod ?? "cgi") ||
      draftedSupportsSnapshot !== toCameraBooleanSelection(camera.supportsSnapshot, true) ||
      draftedSupportsPtz !== toCameraBooleanSelection(camera.supportsPtz, false) ||
      draftedCredentialSecretRef !== (camera.credentialSecretRef ?? "").trim() ||
      Boolean(draftedCredentialUsername) ||
      Boolean(draftedCredentialPassword)
    )
  }

  const handleSaveCamera = async (camera: ManagedCamera) => {
    const nextName = (cameraNameDrafts[camera.id] ?? camera.name).trim()
    const nextCredentialUsername = (cameraCredentialUsernameDrafts[camera.id] ?? "").trim()
    const nextCredentialPassword = (cameraCredentialPasswordDrafts[camera.id] ?? "").trim()
    if (!nextName) {
      setCameraDirectoryFeedback({
        cameraId: camera.id,
        message: "Camera name is required.",
        tone: "error",
      })
      return
    }

    if (
      (nextCredentialUsername && !nextCredentialPassword) ||
      (!nextCredentialUsername && nextCredentialPassword)
    ) {
      setCameraDirectoryFeedback({
        cameraId: camera.id,
        message: "Camera username and password must both be provided together.",
        tone: "error",
      })
      return
    }

    setIsMutating(true)
    setStatusMessage("")
    setCameraDirectoryFeedback(null)
    try {
      await fetchClientApi<ManagedCamera>(`/api/cameras/${camera.id}`, {
        method: "PUT",
        body: JSON.stringify({
          site_id: cameraSiteSelections[camera.id] ?? camera.siteId,
          name: nextName,
          location: (cameraLocationDrafts[camera.id] ?? camera.location ?? "").trim() || null,
          status: cameraStatusDrafts[camera.id] ?? camera.status,
          CameraLink: (cameraStreamDrafts[camera.id] ?? camera.streamUrl ?? "").trim(),
          provider_type: cameraProviderTypeDrafts[camera.id] ?? camera.providerType ?? "reolink",
          network_host:
            (cameraNetworkHostDrafts[camera.id] ?? camera.networkHost ?? "").trim() || null,
          network_port: parseCameraNumberDraft(
            cameraNetworkPortDrafts[camera.id] ?? formatCameraNumberDraft(camera.networkPort)
          ),
          logical_channel: parseCameraNumberDraft(
            cameraLogicalChannelDrafts[camera.id] ?? formatCameraNumberDraft(camera.logicalChannel)
          ),
          snapshot_method:
            cameraSnapshotMethodDrafts[camera.id] ?? camera.snapshotMethod ?? "cgi",
          supports_snapshot: fromCameraBooleanSelection(
            cameraSupportsSnapshotDrafts[camera.id] ??
              toCameraBooleanSelection(camera.supportsSnapshot, true)
          ),
          supports_ptz: fromCameraBooleanSelection(
            cameraSupportsPtzDrafts[camera.id] ??
              toCameraBooleanSelection(camera.supportsPtz, false)
          ),
          credential_secret_ref:
            (cameraCredentialSecretRefDrafts[camera.id] ?? camera.credentialSecretRef ?? "").trim() ||
            null,
          credential_username: nextCredentialUsername || null,
          credential_password: nextCredentialPassword || null,
        }),
      })
      await refreshData()
      setCameraDirectoryFeedback({
        cameraId: camera.id,
        message: `${nextName} updated.`,
        tone: "success",
      })
    } catch (error) {
      setCameraDirectoryFeedback({
        cameraId: camera.id,
        message: error instanceof Error ? error.message : "Unable to update the camera.",
        tone: "error",
      })
    } finally {
      setIsMutating(false)
    }
  }

  const handleReassignCamera = async (cameraId: string) => {
    const nextSiteId = cameraSiteSelections[cameraId]
    if (!nextSiteId) {
      setCameraDirectoryFeedback({
        cameraId,
        message: "Select a jobsite before reassigning the camera.",
        tone: "error",
      })
      return
    }

    setIsMutating(true)
    setStatusMessage("")
    setCameraDirectoryFeedback(null)
    try {
      await fetchClientApi<ManagedCamera>(`/api/cameras/${cameraId}`, {
        method: "PUT",
        body: JSON.stringify({ site_id: nextSiteId }),
      })
      await refreshData()
      setCameraDirectoryFeedback({
        cameraId,
        message: `Camera moved to ${siteById.get(nextSiteId)?.name || "the selected jobsite"}.`,
        tone: "success",
      })
    } catch (error) {
      setCameraDirectoryFeedback({
        cameraId,
        message: error instanceof Error ? error.message : "Unable to reassign the camera.",
        tone: "error",
      })
    } finally {
      setIsMutating(false)
    }
  }

  const handleDeleteCamera = async (cameraId: string) => {
    setIsMutating(true)
    setStatusMessage("")
    try {
      await fetchClientApi<{ deleted: boolean; id: string }>(`/api/cameras/${cameraId}`, {
        method: "DELETE",
      })
      await refreshData()
      setStatusMessage("Camera deleted.")
    } catch (error) {
      setStatusMessage(
        error instanceof Error ? error.message : "Unable to delete the camera."
      )
    } finally {
      setIsMutating(false)
    }
  }

  const handleApproveSite = async (siteId: string) => {
    setIsMutating(true)
    setStatusMessage("")
    try {
      await fetchClientApi<Site>(`/api/sites/${siteId}/approve`, { method: "POST" })
      await refreshData()
      setStatusMessage("Jobsite approval updated.")
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Unable to approve jobsite.")
    } finally {
      setIsMutating(false)
    }
  }

  const handleUpdateSiteLifecycle = async (
    site: Site,
    nextLifecycleStatus: "active" | "archived"
  ) => {
    setIsMutating(true)
    setStatusMessage("")
    setJobsiteDirectoryFeedback(null)
    try {
      await fetchClientApi<Site>(`/api/sites/${site.id}`, {
        method: "PUT",
        body: JSON.stringify({
          lifecycle_status: nextLifecycleStatus,
        }),
      })
      await refreshData()
      setJobsiteDirectoryFeedback({
        siteId: site.id,
        message:
          nextLifecycleStatus === "archived"
            ? `${site.name} archived.`
            : `${site.name} reactivated.`,
        tone: "success",
      })
    } catch (error) {
      setJobsiteDirectoryFeedback({
        siteId: site.id,
        message:
          error instanceof Error ? error.message : "Unable to update the jobsite lifecycle.",
        tone: "error",
      })
    } finally {
      setIsMutating(false)
    }
  }

  const handleCreateSiteReport = async (site: Site) => {
    setIsMutating(true)
    setStatusMessage("")
    try {
      const newReport = await fetchClientApi<Report>("/api/reports", {
        method: "POST",
        body: JSON.stringify({
          site_id: site.id,
          name: `${site.name} Weekly Inspection`,
          type: "weekly",
          format: "pdf",
          workflow_status: "draft",
          metadata: {
            created_from: "management_jobsite_oversight",
          },
        }),
      })

      router.push(`/audit?siteId=${site.id}&reportId=${newReport.id}`)

    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Unable to create the report.")
    } finally {
      setIsMutating(false)
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-foreground">Management</h1>
        <p className="text-muted-foreground">Loading management workspace...</p>
      </div>
    )
  }

  if (!canManageUsers) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold text-foreground">Management</h1>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">
              Only admins and super admins can access the management workspace.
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
          <h1 className="text-2xl font-bold text-foreground">Management</h1>
          <p className="text-muted-foreground">
            Manage users, cameras, and jobsite approvals from one workspace.
          </p>
        </div>
      </div>

      {statusMessage && (
        <p className="rounded-md border border-border bg-muted/50 px-3 py-2 text-sm text-foreground">
          {statusMessage}
        </p>
      )}

      <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as ManagementTab)}>
        <TabsList className={`grid w-full grid-cols-3 ${HUB_TABS_LIST_BASE_CLASS}`}>
          <TabsTrigger value="users" className={HUB_TABS_TRIGGER_CLASS}>
            <Users className={HUB_TABS_ICON_CLASS} />
            Users
          </TabsTrigger>
          <TabsTrigger value="cameras" className={HUB_TABS_TRIGGER_CLASS}>
            <Camera className={HUB_TABS_ICON_CLASS} />
            Cameras
          </TabsTrigger>
          <TabsTrigger value="jobsites" className={HUB_TABS_TRIGGER_CLASS}>
            <MapPin className={HUB_TABS_ICON_CLASS} />
            Jobsites
          </TabsTrigger>
        </TabsList>

        <TabsContent value="users" className="space-y-4">
          <Card>
            <CardHeader>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 text-left"
                onClick={() => setIsCreateAccountOpen((currentValue) => !currentValue)}
              >
                <CardTitle className="flex items-center gap-2">
                  <UserPlus className="h-4 w-4 text-accent" />
                  Create Account
                </CardTitle>
                {isCreateAccountOpen ? (
                  <ChevronUp className="h-4 w-4 text-muted-foreground" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-muted-foreground" />
                )}
              </button>
            </CardHeader>
            {isCreateAccountOpen && (
              <CardContent className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
                <Input
                  aria-label="Create account full name"
                  placeholder="Full name"
                  value={newUserName}
                  onChange={(event) => setNewUserName(event.target.value)}
                />
                <Input
                  aria-label="Create account email"
                  placeholder="Email"
                  type="email"
                  value={newUserEmail}
                  onChange={(event) => setNewUserEmail(event.target.value)}
                />
                <Input
                  aria-label="Create account temporary password"
                  placeholder="Temporary password"
                  type="password"
                  value={newUserPassword}
                  onChange={(event) => setNewUserPassword(event.target.value)}
                />
                <Select value={newUserRole} onValueChange={(value) => setNewUserRole(value as UserRole)}>
                  <SelectTrigger aria-label="Create account role">
                    <SelectValue placeholder="Role" />
                  </SelectTrigger>
                  <SelectContent>
                    {assignableRoles.map((role) => (
                      <SelectItem key={role} value={role} disabled={role === "admin" && !canCreateAdminUsers}>
                        {ROLE_LABELS[role]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {user?.role === "super_admin" && (
                  <Select value={newUserCompanyId} onValueChange={setNewUserCompanyId}>
                    <SelectTrigger aria-label="Create account company">
                      <SelectValue
                        placeholder={
                          companies.length > 0 ? "Select company" : "No companies available"
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {companies.map((company) => (
                        <SelectItem key={company.id} value={company.id}>
                          {company.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                <div className="md:col-span-2 xl:col-span-5">
                  <Button
                    aria-label="Submit create account"
                    className={DASHBOARD_PRIMARY_BUTTON_CLASS}
                    disabled={
                      isMutating ||
                      (user?.role === "super_admin" &&
                        (companies.length === 0 || !newUserCompanyId.trim()))
                    }
                    onClick={() => void handleCreateUser()}
                  >
                    Create account
                  </Button>
                </div>
                {createUserFeedback && (
                  <p
                    className={`rounded-md border px-3 py-2 text-sm md:col-span-2 xl:col-span-5 ${getUserFeedbackClass(createUserFeedback.tone)}`}
                  >
                    {createUserFeedback.message}
                  </p>
                )}
                {user?.role === "super_admin" && companies.length === 0 && (
                  <p className="text-sm text-muted-foreground md:col-span-2 xl:col-span-5">
                    Create at least one company before adding company-scoped accounts.
                  </p>
                )}
                {lastCreatedInvite && inviteMailtoHref && (
                  <div className="rounded-lg border border-border bg-muted/20 p-4 md:col-span-2 xl:col-span-5">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                      <div className="space-y-2">
                        <p className="font-medium text-foreground">Invite Email Helper</p>
                        <p className="text-sm text-muted-foreground">
                          The account is live. Send onboarding details to {lastCreatedInvite.email}
                          and ask the user to rotate the temporary password after first sign-in.
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Temporary password: {lastCreatedInvite.temporaryPassword}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button asChild variant="outline">
                          <a href={inviteMailtoHref}>
                            <Mail className="mr-2 h-4 w-4" />
                            Compose Invite
                          </a>
                        </Button>
                        <Button variant="outline" onClick={() => void handleCopyInviteInstructions()}>
                          <Copy className="mr-2 h-4 w-4" />
                          Copy Invite Text
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            )}
          </Card>

          <div className="grid gap-4 xl:grid-cols-2">
            <Card className="h-full">
              <CardHeader>
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-3 text-left"
                  onClick={() => setIsAssignUserOpen((currentValue) => !currentValue)}
                >
                  <CardTitle className="flex items-center gap-2">
                    <UserCheck className="h-4 w-4 text-accent" />
                    Assign User to Jobsite
                  </CardTitle>
                  {isAssignUserOpen ? (
                    <ChevronUp className="h-4 w-4 text-muted-foreground" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-muted-foreground" />
                  )}
                </button>
              </CardHeader>
              {isAssignUserOpen && (
                <CardContent className="grid gap-3 sm:grid-cols-2">
                  <Select value={selectedUserId} onValueChange={setSelectedUserId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select user" />
                    </SelectTrigger>
                    <SelectContent>
                      {assignableUsers.map((entry) => (
                        <SelectItem key={entry.id} value={entry.id}>
                          {entry.name} ({ROLE_LABELS[entry.role]})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={selectedSiteId} onValueChange={setSelectedSiteId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select jobsite" />
                    </SelectTrigger>
                    <SelectContent>
                      {sites.map((site) => (
                        <SelectItem key={site.id} value={site.id}>
                          {site.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <div className="sm:col-span-2">
                    <Button
                      className={DASHBOARD_PRIMARY_BUTTON_CLASS}
                      disabled={isMutating || !selectedUserId || !selectedSiteId}
                      onClick={() => void handleAssignUser()}
                    >
                      Assign
                    </Button>
                  </div>
                  {assignUserFeedback && (
                    <p
                      className={`rounded-md border px-3 py-2 text-sm sm:col-span-2 ${getUserFeedbackClass(assignUserFeedback.tone)}`}
                    >
                      {assignUserFeedback.message}
                    </p>
                  )}
                </CardContent>
              )}
            </Card>

            <Card className="h-full">
              <CardHeader>
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-3 text-left"
                  onClick={() => setIsRemoveUserOpen((currentValue) => !currentValue)}
                >
                  <CardTitle className="flex items-center gap-2">
                    <UserMinus className="h-4 w-4 text-accent" />
                    Remove User from Jobsite
                  </CardTitle>
                  {isRemoveUserOpen ? (
                    <ChevronUp className="h-4 w-4 text-muted-foreground" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-muted-foreground" />
                  )}
                </button>
              </CardHeader>
              {isRemoveUserOpen && (
                <CardContent className="grid gap-3 sm:grid-cols-2">
                  <Select value={selectedUnassignUserId} onValueChange={setSelectedUnassignUserId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select user" />
                    </SelectTrigger>
                    <SelectContent>
                      {assignableUsers.map((entry) => (
                        <SelectItem key={entry.id} value={entry.id}>
                          {entry.name} ({ROLE_LABELS[entry.role]})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={selectedUnassignSiteId} onValueChange={setSelectedUnassignSiteId}>
                    <SelectTrigger disabled={!selectedUnassignUser || removableSites.length === 0}>
                      <SelectValue
                        placeholder={
                          selectedUnassignUser
                            ? removableSites.length > 0
                              ? "Select assigned jobsite"
                              : "User has no assigned jobsites"
                            : "Select user first"
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {removableSites.map((site) => (
                        <SelectItem key={site.id} value={site.id}>
                          {site.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <div className="sm:col-span-2">
                    <Button
                      className={DASHBOARD_PRIMARY_BUTTON_CLASS}
                      disabled={
                        isMutating ||
                        !selectedUnassignUserId ||
                        !selectedUnassignSiteId ||
                        removableSites.length === 0
                      }
                      onClick={() => void handleUnassignUser()}
                    >
                      Remove
                    </Button>
                  </div>
                  {selectedUnassignUser && removableSites.length === 0 && (
                    <p className="rounded-md border border-border bg-muted/30 px-3 py-2 text-sm text-muted-foreground sm:col-span-2">
                      {selectedUnassignUser.name} is not currently assigned to any jobsites.
                    </p>
                  )}
                  {removeUserFeedback && (
                    <p
                      className={`rounded-md border px-3 py-2 text-sm sm:col-span-2 ${getUserFeedbackClass(removeUserFeedback.tone)}`}
                    >
                      {removeUserFeedback.message}
                    </p>
                  )}
                </CardContent>
              )}
            </Card>
          </div>

          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={userSearchQuery}
              onChange={(event) => setUserSearchQuery(event.target.value)}
              placeholder="Search users by name or email"
              className="pl-9"
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>User Directory</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {filteredUsers.map((entry) => {
                const currentCompanyId = entry.companyId ?? ""
                const selectedCompanyId = userCompanySelections[entry.id] ?? currentCompanyId
                const hasPendingCompanyChange =
                  user?.role === "super_admin" &&
                  selectedCompanyId.trim().length > 0 &&
                  selectedCompanyId !== currentCompanyId
                const currentStatus = entry.accountStatus ?? "active"
                const selectedStatus = userStatusSelections[entry.id] ?? currentStatus
                const hasPendingStatusChange = selectedStatus !== currentStatus

                return (
                  <div key={entry.id} className="rounded-lg border border-border p-4">
                    {userDirectoryFeedback?.userId === entry.id && (
                      <p
                        className={`mb-3 rounded-md border px-3 py-2 text-sm ${getUserFeedbackClass(userDirectoryFeedback.tone)}`}
                      >
                        {userDirectoryFeedback.message}
                      </p>
                    )}
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-medium text-foreground">{entry.name}</p>
                          <Badge variant="outline">{ROLE_LABELS[entry.role]}</Badge>
                          <Badge className={getUserStatusClass(currentStatus)}>
                            {USER_STATUS_LABELS[currentStatus]}
                          </Badge>
                        </div>
                        <p className="mt-1 text-sm text-muted-foreground">{entry.email}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Company:{" "}
                          {entry.companyId
                            ? (companyById.get(entry.companyId)?.name ?? entry.companyId)
                            : "No company assigned"}
                        </p>
                        <p className="mt-2 text-xs text-muted-foreground">
                          {(normalizeAssignedSiteIds(entry.assignedSiteIds)
                            .map((siteId) => siteById.get(siteId)?.name)
                            .filter(Boolean)
                            .join(", ")) || "No assigned jobsites"}
                        </p>
                      </div>
                      {user && canManageTargetRole(user.role, entry.role) ? (
                        <div className="flex w-full flex-col gap-3 lg:w-[240px] lg:shrink-0 lg:self-stretch">
                          {user.role === "super_admin" && (
                            <div className="flex flex-col gap-2">
                              <div className="w-full">
                                <Select
                                  value={selectedCompanyId}
                                  onValueChange={(value) =>
                                    setUserCompanySelections((currentValue) => ({
                                      ...currentValue,
                                      [entry.id]: value,
                                    }))
                                  }
                                >
                                  <SelectTrigger className="w-full">
                                    <SelectValue placeholder="Select company" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {companies.map((company) => (
                                      <SelectItem key={company.id} value={company.id}>
                                        {company.name}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                              {hasPendingCompanyChange && (
                                <div className="flex items-center justify-end gap-2">
                                  <Button
                                    variant="outline"
                                    className="h-9 w-9 shrink-0 px-0"
                                    disabled={isMutating}
                                    aria-label={`Cancel company assignment change for ${entry.name}`}
                                    title="Cancel company assignment change"
                                    onClick={() =>
                                      setUserCompanySelections((currentValue) => ({
                                        ...currentValue,
                                        [entry.id]: currentCompanyId,
                                      }))
                                    }
                                  >
                                    <X className="h-4 w-4" />
                                    <span className="sr-only">Cancel company assignment change</span>
                                  </Button>
                                  <Button
                                    variant="outline"
                                    className="h-9 w-9 shrink-0 border-success/40 px-0 text-success hover:bg-success/10 hover:text-success"
                                    disabled={isMutating || companies.length === 0}
                                    aria-label={`Save company assignment for ${entry.name}`}
                                    title="Save company assignment"
                                    onClick={() => void handleUpdateUserCompany(entry)}
                                  >
                                    <Check className="h-4 w-4" />
                                    <span className="sr-only">Save company assignment</span>
                                  </Button>
                                </div>
                              )}
                            </div>
                          )}
                          <div className="flex flex-col gap-2">
                            <div className="w-full">
                              <Select
                                value={selectedStatus}
                                onValueChange={(value) =>
                                  setUserStatusSelections((currentValue) => ({
                                    ...currentValue,
                                    [entry.id]: value as UserAccountStatus,
                                  }))
                                }
                              >
                                <SelectTrigger className="w-full">
                                  <SelectValue placeholder="Account status" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="pending">Pending</SelectItem>
                                  <SelectItem value="active">Active</SelectItem>
                                  <SelectItem value="disabled">Disabled</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                            {hasPendingStatusChange && (
                              <div className="flex items-center justify-end gap-2">
                                <Button
                                  variant="outline"
                                  className="h-9 w-9 shrink-0 px-0"
                                  disabled={isMutating}
                                  aria-label={`Cancel account status change for ${entry.name}`}
                                  title="Cancel account status change"
                                  onClick={() =>
                                    setUserStatusSelections((currentValue) => ({
                                      ...currentValue,
                                      [entry.id]: currentStatus,
                                    }))
                                  }
                                >
                                  <X className="h-4 w-4" />
                                  <span className="sr-only">Cancel account status change</span>
                                </Button>
                                <Button
                                  variant="outline"
                                  className="h-9 w-9 shrink-0 border-success/40 px-0 text-success hover:bg-success/10 hover:text-success"
                                  disabled={isMutating}
                                  aria-label={`Save account status for ${entry.name}`}
                                  title="Save account status"
                                  onClick={() => void handleUpdateUserStatus(entry)}
                                >
                                  <Check className="h-4 w-4" />
                                  <span className="sr-only">Save account status</span>
                                </Button>
                              </div>
                            )}
                          </div>
                          <div className="flex justify-end pt-1 lg:mt-auto">
                            <Button
                              variant="outline"
                              disabled={isMutating || entry.id === user.id}
                              onClick={() => void handleDeleteUser(entry)}
                            >
                              <Trash2 className="mr-2 h-4 w-4" />
                              Delete
                            </Button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </div>
                )
              })}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="cameras" className="space-y-4">
          <Card id="create-camera">
            <CardHeader>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 text-left"
                onClick={() => setIsCreateCameraOpen((currentValue) => !currentValue)}
                aria-expanded={isCreateCameraOpen}
              >
                <CardTitle className="flex items-center gap-2">
                  <Camera className="h-4 w-4 text-accent" />
                  Create Camera
                </CardTitle>
                {isCreateCameraOpen ? (
                  <ChevronUp className="h-4 w-4 text-muted-foreground" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-muted-foreground" />
                )}
              </button>
            </CardHeader>
            {isCreateCameraOpen && <CardContent className="space-y-4">
              {selectedCreateCameraSite && (
                <p className="text-sm text-muted-foreground">
                  Creating a camera for <span className="font-medium text-foreground">{selectedCreateCameraSite.name}</span>.
                </p>
              )}
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-12">
                <div className={`${CAMERA_CREATE_FIELD_CLASS} sm:col-span-1 xl:col-span-4`}>
                  <label className={CAMERA_CREATE_LABEL_CLASS}>Jobsite</label>
                  <Select value={newCameraSiteId} onValueChange={setNewCameraSiteId}>
                    <SelectTrigger className={CAMERA_CREATE_INPUT_CLASS}>
                      <SelectValue placeholder="Choose the jobsite this camera belongs to" />
                    </SelectTrigger>
                    <SelectContent>
                      {sites.map((site) => (
                        <SelectItem key={site.id} value={site.id}>
                          {site.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className={`${CAMERA_CREATE_FIELD_CLASS} sm:col-span-1 xl:col-span-4`}>
                  <label className={CAMERA_CREATE_LABEL_CLASS}>Camera Name</label>
                  <Input
                    className={CAMERA_CREATE_INPUT_CLASS}
                    placeholder="Example: North Entrance PTZ Camera"
                    value={newCameraName}
                    onChange={(event) => setNewCameraName(event.target.value)}
                  />
                </div>

                <div className={`${CAMERA_CREATE_FIELD_CLASS} sm:col-span-2 xl:col-span-4`}>
                  <label className={CAMERA_CREATE_LABEL_CLASS}>Camera Location</label>
                  <Input
                    className={CAMERA_CREATE_INPUT_CLASS}
                    placeholder="Example: Main gate, west fence line, trailer roof"
                    value={newCameraLocation}
                    onChange={(event) => setNewCameraLocation(event.target.value)}
                  />
                </div>

                <div className={`${CAMERA_CREATE_FIELD_CLASS} sm:col-span-2 xl:col-span-6`}>
                  <label className={CAMERA_CREATE_LABEL_CLASS}>Stream URL</label>
                  <Input
                    className={CAMERA_CREATE_INPUT_CLASS}
                    placeholder="Optional: https://camera.example/live.m3u8 or rtsp://camera.example/stream"
                    value={newCameraStreamUrl}
                    onChange={(event) => setNewCameraStreamUrl(event.target.value)}
                  />
                </div>

                <div className={`${CAMERA_CREATE_FIELD_CLASS} sm:col-span-1 xl:col-span-3`}>
                  <label className={CAMERA_CREATE_LABEL_CLASS}>Provider</label>
                  <Select
                    value={newCameraProviderType}
                    onValueChange={(value) => setNewCameraProviderType(value as CameraProviderSelection)}
                  >
                    <SelectTrigger className={CAMERA_CREATE_INPUT_CLASS}>
                      <SelectValue placeholder="Choose the camera provider" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="reolink">Reolink</SelectItem>
                      <SelectItem value="generic">Generic</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className={`${CAMERA_CREATE_FIELD_CLASS} sm:col-span-1 xl:col-span-3`}>
                  <label className={CAMERA_CREATE_LABEL_CLASS}>Camera Status</label>
                  <Select
                    value={newCameraStatus}
                    onValueChange={(value) => setNewCameraStatus(value as ManagedCamera["status"])}
                  >
                    <SelectTrigger className={CAMERA_CREATE_INPUT_CLASS}>
                      <SelectValue placeholder="Choose the current camera status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="online">Online</SelectItem>
                      <SelectItem value="offline">Offline</SelectItem>
                      <SelectItem value="maintenance">Maintenance</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className={`${CAMERA_CREATE_FIELD_CLASS} sm:col-span-2 xl:col-span-5`}>
                  <label className={CAMERA_CREATE_LABEL_CLASS}>Camera Host / IP</label>
                  <Input
                    className={CAMERA_CREATE_INPUT_CLASS}
                    placeholder="Example: 192.168.1.50 or 92.112.51.158"
                    value={newCameraNetworkHost}
                    onChange={(event) => setNewCameraNetworkHost(event.target.value)}
                  />
                </div>

                <div className={`${CAMERA_CREATE_FIELD_CLASS} sm:col-span-1 xl:col-span-2`}>
                  <label className={CAMERA_CREATE_LABEL_CLASS}>Port</label>
                  <Input
                    type="number"
                    className={CAMERA_CREATE_INPUT_CLASS}
                    placeholder="Example: 8080"
                    value={newCameraNetworkPort}
                    onChange={(event) => setNewCameraNetworkPort(event.target.value)}
                  />
                </div>

                <div className={`${CAMERA_CREATE_FIELD_CLASS} sm:col-span-1 xl:col-span-2`}>
                  <label className={CAMERA_CREATE_LABEL_CLASS}>Channel</label>
                  <Input
                    type="number"
                    className={CAMERA_CREATE_INPUT_CLASS}
                    placeholder="Example: 0"
                    value={newCameraLogicalChannel}
                    onChange={(event) => setNewCameraLogicalChannel(event.target.value)}
                  />
                </div>

                <div className={`${CAMERA_CREATE_FIELD_CLASS} sm:col-span-2 xl:col-span-3`}>
                  <label className={CAMERA_CREATE_LABEL_CLASS}>Snapshot Method</label>
                  <Select
                    value={newCameraSnapshotMethod}
                    onValueChange={(value) =>
                      setNewCameraSnapshotMethod(value as CameraSnapshotMethodSelection)
                    }
                  >
                    <SelectTrigger className={CAMERA_CREATE_INPUT_CLASS}>
                      <SelectValue placeholder="Choose how the worker should capture images" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="cgi">CGI Snapshot</SelectItem>
                      <SelectItem value="rtsp_frame">RTSP Frame</SelectItem>
                      <SelectItem value="manual">Manual</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className={`${CAMERA_CREATE_FIELD_CLASS} sm:col-span-2 xl:col-span-3`}>
                  <label className={CAMERA_CREATE_LABEL_CLASS}>Camera Username</label>
                  <Input
                    className={CAMERA_CREATE_INPUT_CLASS}
                    placeholder="Example: admin"
                    value={newCameraCredentialUsername}
                    onChange={(event) => setNewCameraCredentialUsername(event.target.value)}
                  />
                </div>

                <div className={`${CAMERA_CREATE_FIELD_CLASS} sm:col-span-2 xl:col-span-3`}>
                  <label className={CAMERA_CREATE_LABEL_CLASS}>Camera Password</label>
                  <Input
                    type="password"
                    className={CAMERA_CREATE_INPUT_CLASS}
                    placeholder="Enter the camera password"
                    value={newCameraCredentialPassword}
                    onChange={(event) => setNewCameraCredentialPassword(event.target.value)}
                  />
                </div>

                <div className={`${CAMERA_CREATE_FIELD_CLASS} sm:col-span-2 xl:col-span-3`}>
                  <label className={CAMERA_CREATE_LABEL_CLASS}>Credential Alias</label>
                  <Input
                    className={CAMERA_CREATE_INPUT_CLASS}
                    placeholder="Optional: north_entrance_primary"
                    value={newCameraCredentialSecretRef}
                    onChange={(event) => setNewCameraCredentialSecretRef(event.target.value)}
                  />
                </div>

                <div className={`${CAMERA_CREATE_FIELD_CLASS} sm:col-span-1 xl:col-span-6`}>
                  <label className={CAMERA_CREATE_LABEL_CLASS}>Snapshot Capability</label>
                  <Select
                    value={newCameraSupportsSnapshot}
                    onValueChange={(value) =>
                      setNewCameraSupportsSnapshot(value as CameraBooleanSelection)
                    }
                  >
                    <SelectTrigger className={CAMERA_CREATE_INPUT_CLASS}>
                      <SelectValue placeholder="Choose whether this camera should capture snapshots" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="true">Snapshots enabled</SelectItem>
                      <SelectItem value="false">Snapshots disabled</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className={`${CAMERA_CREATE_FIELD_CLASS} sm:col-span-1 xl:col-span-6`}>
                  <label className={CAMERA_CREATE_LABEL_CLASS}>PTZ Capability</label>
                  <Select
                    value={newCameraSupportsPtz}
                    onValueChange={(value) => setNewCameraSupportsPtz(value as CameraBooleanSelection)}
                  >
                    <SelectTrigger className={CAMERA_CREATE_INPUT_CLASS}>
                      <SelectValue placeholder="Choose whether this camera supports PTZ control" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="true">PTZ enabled</SelectItem>
                      <SelectItem value="false">PTZ disabled</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <Button className={DASHBOARD_PRIMARY_BUTTON_CLASS} disabled={!canManageCameras || isMutating} onClick={() => void handleCreateCamera()}>
                Add camera
              </Button>
              {createCameraFeedback && (
                <p
                  className={`rounded-md border px-3 py-2 text-sm ${getUserFeedbackClass(
                    createCameraFeedback.tone
                  )}`}
                >
                  {createCameraFeedback.message}
                </p>
              )}
            </CardContent>}
          </Card>

          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={cameraSearchQuery}
              onChange={(event) => setCameraSearchQuery(event.target.value)}
              placeholder="Search cameras by name or jobsite"
              className="pl-9"
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Camera Inventory</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {filteredCameras.length === 0 ? (
                <p className="text-sm text-muted-foreground">No cameras are currently configured.</p>
              ) : (
                filteredCameras.map((camera) => {
                  const isCameraCardOpen = cameraCardOpenState[camera.id] ?? false
                  const cameraSiteName = siteById.get(camera.siteId)?.name || camera.siteId
                  const cameraSummary =
                    camera.location ||
                    camera.networkHost ||
                    camera.streamUrl ||
                    "No location or network details provided."
                  const cameraReadiness = getCameraOperationalReadiness(camera)

                  return (
                  <div key={camera.id} className="rounded-lg border border-border p-4">
                    <button
                      type="button"
                      className="flex w-full items-start justify-between gap-4 text-left"
                      onClick={() =>
                        setCameraCardOpenState((currentValue) => ({
                          ...currentValue,
                          [camera.id]: !isCameraCardOpen,
                        }))
                      }
                      aria-expanded={isCameraCardOpen}
                    >
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-medium text-foreground">{camera.name}</p>
                          <Badge variant="outline">{camera.status}</Badge>
                          <Badge className="bg-muted text-muted-foreground">{cameraSiteName}</Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">{cameraSummary}</p>
                        <div className="flex flex-wrap gap-2">
                          <Badge className={getReadinessBadgeClass(cameraReadiness.snapshot.tone)}>
                            {cameraReadiness.snapshot.label}
                          </Badge>
                          <Badge className={getReadinessBadgeClass(cameraReadiness.liveView.tone)}>
                            {cameraReadiness.liveView.label}
                          </Badge>
                          <Badge className={getReadinessBadgeClass(cameraReadiness.control.tone)}>
                            {cameraReadiness.control.label}
                          </Badge>
                        </div>
                      </div>
                      {isCameraCardOpen ? (
                        <ChevronUp className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
                      ) : (
                        <ChevronDown className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
                      )}
                    </button>
                    {cameraDirectoryFeedback?.cameraId === camera.id && (
                      <p
                        className={`mt-4 rounded-md border px-3 py-2 text-sm ${getUserFeedbackClass(
                          cameraDirectoryFeedback.tone
                        )}`}
                      >
                        {cameraDirectoryFeedback.message}
                      </p>
                    )}
                    {isCameraCardOpen && (
                    <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr),240px]">
                      <div className="space-y-4">
                        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-12">
                          <div className={`${CAMERA_INVENTORY_FIELD_CLASS} sm:col-span-1 xl:col-span-4`}>
                            <label className={CAMERA_INVENTORY_LABEL_CLASS}>Camera Name</label>
                            <Input
                              className={CAMERA_CREATE_INPUT_CLASS}
                              value={cameraNameDrafts[camera.id] ?? camera.name}
                              onChange={(event) =>
                                setCameraNameDrafts((currentValue) => ({
                                  ...currentValue,
                                  [camera.id]: event.target.value,
                                }))
                              }
                              placeholder="Example: North Entrance PTZ Camera"
                            />
                          </div>
                          <div className={`${CAMERA_INVENTORY_FIELD_CLASS} sm:col-span-1 xl:col-span-4`}>
                            <label className={CAMERA_INVENTORY_LABEL_CLASS}>Camera Location</label>
                            <Input
                              className={CAMERA_CREATE_INPUT_CLASS}
                              value={cameraLocationDrafts[camera.id] ?? camera.location ?? ""}
                              onChange={(event) =>
                                setCameraLocationDrafts((currentValue) => ({
                                  ...currentValue,
                                  [camera.id]: event.target.value,
                                }))
                              }
                              placeholder="Example: Main gate, trailer roof, west fence line"
                            />
                          </div>
                          <div className={`${CAMERA_INVENTORY_FIELD_CLASS} sm:col-span-2 xl:col-span-4`}>
                            <label className={CAMERA_INVENTORY_LABEL_CLASS}>Stream URL</label>
                            <Input
                              className={CAMERA_CREATE_INPUT_CLASS}
                              value={cameraStreamDrafts[camera.id] ?? camera.streamUrl ?? ""}
                              onChange={(event) =>
                                setCameraStreamDrafts((currentValue) => ({
                                  ...currentValue,
                                  [camera.id]: event.target.value,
                                }))
                              }
                              placeholder="Optional: https://camera.example/live.m3u8 or rtsp://camera.example/stream"
                            />
                            <p className="text-[11px] font-medium text-muted-foreground/80">
                              Leave blank unless this camera has a real stream endpoint. Saved snapshots remain the default evidence path.
                            </p>
                          </div>
                          <div className={`${CAMERA_INVENTORY_FIELD_CLASS} sm:col-span-1 xl:col-span-3`}>
                            <label className={CAMERA_INVENTORY_LABEL_CLASS}>Provider</label>
                            <Select
                              value={
                                cameraProviderTypeDrafts[camera.id] ??
                                camera.providerType ??
                                "reolink"
                              }
                              onValueChange={(value) =>
                                setCameraProviderTypeDrafts((currentValue) => ({
                                  ...currentValue,
                                  [camera.id]: value as CameraProviderSelection,
                                }))
                              }
                            >
                              <SelectTrigger className={CAMERA_CREATE_INPUT_CLASS}>
                                <SelectValue placeholder="Choose the camera provider" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="reolink">Reolink</SelectItem>
                                <SelectItem value="generic">Generic</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className={`${CAMERA_INVENTORY_FIELD_CLASS} sm:col-span-2 xl:col-span-5`}>
                            <label className={CAMERA_INVENTORY_LABEL_CLASS}>Camera Host / IP</label>
                            <Input
                              className={CAMERA_CREATE_INPUT_CLASS}
                              value={cameraNetworkHostDrafts[camera.id] ?? camera.networkHost ?? ""}
                              onChange={(event) =>
                                setCameraNetworkHostDrafts((currentValue) => ({
                                  ...currentValue,
                                  [camera.id]: event.target.value,
                                }))
                              }
                              placeholder="Example: 192.168.1.50 or 92.112.51.158"
                            />
                          </div>
                          <div className={`${CAMERA_INVENTORY_FIELD_CLASS} sm:col-span-1 xl:col-span-2`}>
                            <label className={CAMERA_INVENTORY_LABEL_CLASS}>Port</label>
                            <Input
                              type="number"
                              className={CAMERA_CREATE_INPUT_CLASS}
                              value={
                                cameraNetworkPortDrafts[camera.id] ??
                                formatCameraNumberDraft(camera.networkPort)
                              }
                              onChange={(event) =>
                                setCameraNetworkPortDrafts((currentValue) => ({
                                  ...currentValue,
                                  [camera.id]: event.target.value,
                                }))
                              }
                              placeholder="Example: 8080"
                            />
                          </div>
                          <div className={`${CAMERA_INVENTORY_FIELD_CLASS} sm:col-span-1 xl:col-span-2`}>
                            <label className={CAMERA_INVENTORY_LABEL_CLASS}>Channel</label>
                            <Input
                              type="number"
                              className={CAMERA_CREATE_INPUT_CLASS}
                              value={
                                cameraLogicalChannelDrafts[camera.id] ??
                                formatCameraNumberDraft(camera.logicalChannel)
                              }
                              onChange={(event) =>
                                setCameraLogicalChannelDrafts((currentValue) => ({
                                  ...currentValue,
                                  [camera.id]: event.target.value,
                                }))
                              }
                              placeholder="Example: 0"
                            />
                          </div>
                          <div className={`${CAMERA_INVENTORY_FIELD_CLASS} sm:col-span-2 xl:col-span-3`}>
                            <label className={CAMERA_INVENTORY_LABEL_CLASS}>Snapshot Method</label>
                            <Select
                              value={
                                cameraSnapshotMethodDrafts[camera.id] ??
                                camera.snapshotMethod ??
                                "cgi"
                              }
                              onValueChange={(value) =>
                                setCameraSnapshotMethodDrafts((currentValue) => ({
                                  ...currentValue,
                                  [camera.id]: value as CameraSnapshotMethodSelection,
                                }))
                              }
                            >
                              <SelectTrigger className={CAMERA_CREATE_INPUT_CLASS}>
                                <SelectValue placeholder="Choose how snapshots should be captured" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="cgi">CGI Snapshot</SelectItem>
                                <SelectItem value="rtsp_frame">RTSP Frame</SelectItem>
                                <SelectItem value="manual">Manual</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className={`${CAMERA_INVENTORY_FIELD_CLASS} sm:col-span-2 xl:col-span-3`}>
                            <label className={CAMERA_INVENTORY_LABEL_CLASS}>Camera Username</label>
                            <Input
                              className={CAMERA_CREATE_INPUT_CLASS}
                              value={cameraCredentialUsernameDrafts[camera.id] ?? ""}
                              onChange={(event) =>
                                setCameraCredentialUsernameDrafts((currentValue) => ({
                                  ...currentValue,
                                  [camera.id]: event.target.value,
                                }))
                              }
                              placeholder="Leave blank to keep the existing stored username"
                            />
                          </div>
                          <div className={`${CAMERA_INVENTORY_FIELD_CLASS} sm:col-span-2 xl:col-span-3`}>
                            <label className={CAMERA_INVENTORY_LABEL_CLASS}>Camera Password</label>
                            <Input
                              type="password"
                              className={CAMERA_CREATE_INPUT_CLASS}
                              value={cameraCredentialPasswordDrafts[camera.id] ?? ""}
                              onChange={(event) =>
                                setCameraCredentialPasswordDrafts((currentValue) => ({
                                  ...currentValue,
                                  [camera.id]: event.target.value,
                                }))
                              }
                              placeholder="Leave blank to keep the existing stored password"
                            />
                          </div>
                          <div className={`${CAMERA_INVENTORY_FIELD_CLASS} sm:col-span-2 xl:col-span-3`}>
                            <label className={CAMERA_INVENTORY_LABEL_CLASS}>Credential Alias</label>
                            <Input
                              className={CAMERA_CREATE_INPUT_CLASS}
                              value={
                                cameraCredentialSecretRefDrafts[camera.id] ??
                                camera.credentialSecretRef ??
                                ""
                              }
                              onChange={(event) =>
                                setCameraCredentialSecretRefDrafts((currentValue) => ({
                                  ...currentValue,
                                  [camera.id]: event.target.value,
                                }))
                              }
                              placeholder="Optional: north_entrance_primary"
                            />
                          </div>
                          <div className={`${CAMERA_INVENTORY_FIELD_CLASS} sm:col-span-1 xl:col-span-3`}>
                            <label className={CAMERA_INVENTORY_LABEL_CLASS}>Camera Status</label>
                            <Select
                              value={cameraStatusDrafts[camera.id] ?? camera.status}
                              onValueChange={(value) =>
                                setCameraStatusDrafts((currentValue) => ({
                                  ...currentValue,
                                  [camera.id]: value as ManagedCamera["status"],
                                }))
                              }
                            >
                              <SelectTrigger className={CAMERA_CREATE_INPUT_CLASS}>
                                <SelectValue placeholder="Choose the current camera status" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="online">Online</SelectItem>
                                <SelectItem value="offline">Offline</SelectItem>
                                <SelectItem value="maintenance">Maintenance</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className={`${CAMERA_INVENTORY_FIELD_CLASS} sm:col-span-1 xl:col-span-3`}>
                            <label className={CAMERA_INVENTORY_LABEL_CLASS}>Snapshot Capability</label>
                            <Select
                              value={
                                cameraSupportsSnapshotDrafts[camera.id] ??
                                toCameraBooleanSelection(camera.supportsSnapshot, true)
                              }
                              onValueChange={(value) =>
                                setCameraSupportsSnapshotDrafts((currentValue) => ({
                                  ...currentValue,
                                  [camera.id]: value as CameraBooleanSelection,
                                }))
                              }
                            >
                              <SelectTrigger className={CAMERA_CREATE_INPUT_CLASS}>
                                <SelectValue placeholder="Choose whether snapshots are enabled" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="true">Snapshots enabled</SelectItem>
                                <SelectItem value="false">Snapshots disabled</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className={`${CAMERA_INVENTORY_FIELD_CLASS} sm:col-span-1 xl:col-span-3`}>
                            <label className={CAMERA_INVENTORY_LABEL_CLASS}>PTZ Capability</label>
                            <Select
                              value={
                                cameraSupportsPtzDrafts[camera.id] ??
                                toCameraBooleanSelection(camera.supportsPtz, false)
                              }
                              onValueChange={(value) =>
                                setCameraSupportsPtzDrafts((currentValue) => ({
                                  ...currentValue,
                                  [camera.id]: value as CameraBooleanSelection,
                                }))
                              }
                            >
                              <SelectTrigger className={CAMERA_CREATE_INPUT_CLASS}>
                                <SelectValue placeholder="Choose whether PTZ control is enabled" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="true">PTZ enabled</SelectItem>
                                <SelectItem value="false">PTZ disabled</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Enter a username and password together to replace the encrypted credentials stored for this camera. Leave them blank to keep the current stored secret or continue using the worker fallback path. The alias stays as the worker-facing reference and can still fall back to `CAMERA_CREDENTIALS_JSON` when needed.
                        </p>
                      </div>
                      <div className="space-y-3">
                        <div className="rounded-lg border border-border bg-muted/20 p-3">
                          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Operational Readiness
                          </p>
                          <div className="mt-3 flex flex-wrap gap-2">
                            <Badge className={getReadinessBadgeClass(cameraReadiness.snapshot.tone)}>
                              {cameraReadiness.snapshot.label}
                            </Badge>
                            <Badge className={getReadinessBadgeClass(cameraReadiness.liveView.tone)}>
                              {cameraReadiness.liveView.label}
                            </Badge>
                            <Badge className={getReadinessBadgeClass(cameraReadiness.control.tone)}>
                              {cameraReadiness.control.label}
                            </Badge>
                          </div>
                          <p className="mt-3 text-xs text-muted-foreground">
                            {cameraReadiness.detail}
                          </p>
                        </div>
                        <div className={CAMERA_INVENTORY_FIELD_CLASS}>
                          <label className={CAMERA_INVENTORY_LABEL_CLASS}>Assigned Jobsite</label>
                          <Select
                            value={cameraSiteSelections[camera.id] ?? camera.siteId}
                            onValueChange={(value) =>
                              setCameraSiteSelections((currentValue) => ({
                                ...currentValue,
                                [camera.id]: value,
                              }))
                            }
                          >
                            <SelectTrigger className={`min-w-[220px] ${CAMERA_CREATE_INPUT_CLASS}`}>
                              <SelectValue placeholder="Choose a new jobsite assignment" />
                            </SelectTrigger>
                            <SelectContent>
                              {sites.map((site) => (
                                <SelectItem key={site.id} value={site.id}>
                                  {site.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <Button
                          variant="outline"
                          disabled={
                            !canManageCameras ||
                            isMutating ||
                            (cameraSiteSelections[camera.id] ?? camera.siteId) === camera.siteId
                          }
                          onClick={() => void handleReassignCamera(camera.id)}
                        >
                          Move camera
                        </Button>
                        <Button
                          disabled={
                            !canManageCameras || isMutating || !cameraHasUnsavedChanges(camera)
                          }
                          onClick={() => void handleSaveCamera(camera)}
                        >
                          Save details
                        </Button>
                        <Button
                          variant="outline"
                          disabled={!canManageCameras || isMutating}
                          onClick={() => void handleDeleteCamera(camera.id)}
                        >
                          <Trash2 className="mr-2 h-4 w-4" />
                          Delete
                        </Button>
                      </div>
                    </div>
                    )}
                  </div>
                )})
              )}
              <p className="text-xs text-muted-foreground">
                Camera assignment, camera metadata, and stream endpoint placeholders are handled here. Readiness badges describe the current snapshot-first MVP state rather than promising full live-stream or PTZ verification.
              </p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="jobsites" className="space-y-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={jobsiteSearchQuery}
              onChange={(event) => setJobsiteSearchQuery(event.target.value)}
              placeholder="Search jobsites by name or location"
              className="pl-9"
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Jobsite Oversight</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {filteredSites.map((site) => (
                <div key={site.id} className="rounded-lg border border-border p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium text-foreground">{site.name}</p>
                        <Badge className={getLifecycleClass(site)}>
                          {getLifecycleLabel(site)}
                        </Badge>
                        <Badge variant="outline">{site.status}</Badge>
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {site.location || "Location pending"}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-4 text-xs text-muted-foreground">
                        <span>{assignedUserCountBySiteId[site.id] ?? 0} assigned users</span>
                        <span>{site.cameras} cameras linked</span>
                        <span>{site.complianceScore}% compliance</span>
                      </div>
                      {jobsiteDirectoryFeedback?.siteId === site.id && (
                        <p
                          className={`mt-3 rounded-md border px-3 py-2 text-sm ${getUserFeedbackClass(
                            jobsiteDirectoryFeedback.tone
                          )}`}
                        >
                          {jobsiteDirectoryFeedback.message}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/dashboard/jobsites/${site.id}`}>Open Jobsite</Link>
                      </Button>
                      {(site.lifecycleStatus === "pending" || site.needsReview) && (
                        <Button asChild variant="outline" size="sm">
                          <Link href={`/dashboard/pending?site=${site.id}`}>
                            <ArrowUpRight className="mr-2 h-4 w-4" />
                            Open Pending Workspace
                          </Link>
                        </Button>
                      )}
                      {canInitiateReports && site.lifecycleStatus === "active" && (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isMutating}
                          onClick={() => void handleCreateSiteReport(site)}
                        >
                          Create Report
                        </Button>
                      )}
                      {canApprovePendingJobsites &&
                        site.lifecycleStatus !== "pending" &&
                        site.needsReview && (
                          <Button size="sm" disabled={isMutating} onClick={() => void handleApproveSite(site.id)}>
                            Clear review
                          </Button>
                        )}
                      {canManageJobsites && site.lifecycleStatus !== "pending" && (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isMutating}
                          onClick={() =>
                            void handleUpdateSiteLifecycle(
                              site,
                              site.lifecycleStatus === "archived" ? "active" : "archived"
                            )
                          }
                        >
                          {site.lifecycleStatus === "archived" ? (
                            <>
                              <ArchiveRestore className="mr-2 h-4 w-4" />
                              Reactivate
                            </>
                          ) : (
                            <>
                              <Archive className="mr-2 h-4 w-4" />
                              Archive
                            </>
                          )}
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
