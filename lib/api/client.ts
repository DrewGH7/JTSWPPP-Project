/**
 * Dashboard API Client
 *
 * This client is the adapter layer between backend route contracts and the
 * frontend dashboard type system. The backend returns `{ data }` wrappers and
 * snake_case rows, while dashboard components consume camelCase models.
 *
 * Only modules without backend support remain mock-backed. Supported modules
 * now default to the real API unless mock mode is explicitly enabled.
 */

import type {
  Alert,
  ApiResponse,
  Camera,
  CameraSiteAssignment,
  Company,
  ComplianceEvent,
  CreateSiteInput,
  DashboardMetrics,
  Photo,
  Report,
  ReportFormat,
  ReportType,
  Site,
  SitePublicLink,
  SiteStatus,
  User,
  UserAccountStatus,
  UserJobSiteAssignment,
  UserRole,
} from '@/types'

import { mapBackendPrivilegeToRole } from '@/lib/auth/backend-session'
import { fetchWithSessionRefresh } from '@/lib/auth/client-session-refresh'
import {
  mockApi,
  mockCameraSiteAssignments,
  mockSitePublicLinks,
  mockUserJobSiteAssignments,
} from '@/lib/mock-data'

// Browser dashboard traffic must stay same-origin so auth cookies, middleware
// refresh, and protected API routes all operate on the deployed app host.
// Keep an optional env override only for non-browser contexts.
const API_BASE_URL =
  typeof window === 'undefined'
    ? (process.env.NEXT_PUBLIC_API_URL || '/api').replace(/\/$/, '')
    : '/api'

// Only modules without stable backend support stay mock-backed. Supported
// site/report/user flows use the real backend regardless of demo env flags.
const USE_MOCK_ASSIGNMENTS = true
const USE_MOCK_DASHBOARD_METRICS = true

interface ApiErrorPayload {
  error?: string
}

interface BackendSiteRow {
  id: string
  company_id: string
  name: string
  location: string | null
  status: 'compliant' | 'non_compliant' | 'warning' | 'pending'
  lifecycle_status?: 'pending' | 'active' | 'archived' | null
  compliance_score: number
  thumbnail?: string | null
  noi_days_remaining?: number | null
  noi_total_days?: number | null
  project_manager?: string | null
  phone?: string | null
  start_date?: string | null
  estimated_completion?: string | null
  last_inspection?: string | null
  camera_uuids?: string[] | null
  site_contact_name?: string | null
  site_contact_phone?: string | null
  site_contact_email?: string | null
  public_slug?: string | null
  needs_review?: boolean | null
  review_requested_at?: string | null
  approved_at?: string | null
  metadata?: Record<string, unknown> | null
  created_at: string
  updated_at: string
}

interface BackendCameraRow {
  id: string
  site_id: string
  name: string
  location?: string | null
  status: 'online' | 'offline' | 'maintenance'
  thumbnail_url?: string | null
  last_active?: string | null
  compliance_status: 'compliant' | 'non_compliant' | 'warning'
  CameraLink?: string | null
  provider_type?: 'reolink' | 'generic' | null
  network_host?: string | null
  network_port?: number | null
  logical_channel?: number | null
  snapshot_method?: 'cgi' | 'rtsp_frame' | 'manual' | null
  stream_protocol?: 'http' | 'https' | 'rtsp' | 'hls' | null
  live_relay_enabled?: boolean | null
  supports_snapshot?: boolean | null
  supports_ptz?: boolean | null
  credential_secret_ref?: string | null
  last_snapshot_at?: string | null
  last_snapshot_status?: 'idle' | 'captured' | 'failed' | 'pending' | null
  created_at: string
}

interface BackendAlertRow {
  id: string
  site_id: string
  camera_id?: string | null
  type: string
  severity: Alert['severity']
  title: string
  description?: string | null
  status: 'active' | 'resolved' | 'dismissed'
  image_url?: string | null
  created_at: string
}

interface BackendComplianceEventRow {
  id: string
  site_id: string
  type: 'inspection' | 'violation' | 'correction' | 'audit' | 'report'
  title: string
  description?: string | null
  status: 'info' | 'warning' | 'critical' | 'resolved'
  event_time: string
}

interface BackendReportRow {
  id: string
  site_id: string
  initiated_by_user_id?: string | null
  assigned_inspector_user_id?: string | null
  name: string
  type: 'daily' | 'weekly' | 'monthly' | 'incident' | 'audit'
  format: 'pdf' | 'csv' | 'xlsx'
  file_size?: string | null
  generated_at: string
  report_path?: string | null
  workflow_status?:
    | 'draft'
    | 'pending_review'
    | 'reviewed'
    | 'finalized'
    | 'cancelled'
    | null
  submitted_at?: string | null
  reviewed_at?: string | null
  reviewed_by_user_id?: string | null
  finalized_at?: string | null
  published_at?: string | null
  metadata?: Record<string, unknown> | null
}

interface BackendPhotoRow {
  id: string
  site_id: string
  camera_id?: string | null
  url: string
  caption?: string | null
  taken_at: string
}

interface BackendUserRow {
  uuid: string
  email: string
  first_name: string
  last_name: string
  privilege: string
  company_id?: string | null
  created_at: string
  sites_assigned?: string[] | null
  account_status?: UserAccountStatus | null
  disabled_at?: string | null
}

interface BackendCompanyRow {
  id: string
  name: string
  review_status?: 'pending_review' | 'active' | 'archived' | null
  contact_name?: string | null
  contact_email?: string | null
  contact_phone?: string | null
  metadata?: Record<string, unknown> | null
  created_at: string
  updated_at: string
}

function getApiErrorMessage(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') {
    return null
  }

  return (payload as ApiErrorPayload).error ?? null
}

function extractApiData<T>(payload: unknown): T {
  if (!payload || typeof payload !== 'object' || !('data' in payload)) {
    throw new Error('Malformed API response.')
  }

  return (payload as { data: T }).data
}

function normalizeSiteStatus(
  status: BackendSiteRow['status'] | BackendCameraRow['compliance_status'],
): SiteStatus {
  if (status === 'non_compliant') {
    return 'non-compliant'
  }

  return status
}

function normalizeAlertType(type: BackendAlertRow['type']): Alert['type'] {
  const normalized = type.trim().toLowerCase()

  if (
    normalized === 'debris' ||
    normalized === 'erosion' ||
    normalized === 'sediment' ||
    normalized === 'bmp_failure' ||
    normalized === 'runoff' ||
    normalized === 'equipment'
  ) {
    return normalized
  }

  return 'other'
}

function normalizeAlertStatus(
  status: BackendAlertRow['status'],
): Alert['status'] {
  if (status === 'dismissed') {
    return 'acknowledged'
  }

  return status
}

function normalizeComplianceEventType(
  type: BackendComplianceEventRow['type'],
): ComplianceEvent['type'] {
  if (type === 'inspection' || type === 'report') {
    return type
  }

  if (type === 'violation') {
    return 'alert'
  }

  return 'maintenance'
}

function normalizeComplianceEventStatus(
  status: BackendComplianceEventRow['status'],
): ComplianceEvent['status'] {
  if (status === 'info' || status === 'resolved') {
    return status
  }

  return 'warning'
}

function normalizeReportType(type: BackendReportRow['type']): ReportType {
  if (type === 'daily' || type === 'weekly' || type === 'monthly') {
    return type
  }

  return 'custom'
}

function normalizeReportFormat(
  format: BackendReportRow['format'],
): ReportFormat {
  if (format === 'xlsx') {
    return 'excel'
  }

  return format
}

function normalizeAssignedSiteIds(
  siteIds: string[] | null | undefined,
): string[] {
  if (!siteIds?.length) {
    return []
  }

  return Array.from(
    new Set(
      siteIds
        .map((siteId) => siteId?.toString().trim())
        .filter((siteId): siteId is string => Boolean(siteId)),
    ),
  )
}

function toDashboardSite(row: BackendSiteRow): Site {
  return {
    id: row.id,
    companyId: row.company_id,
    name: row.name,
    location: row.location ?? '',
    status: normalizeSiteStatus(row.status),
    lifecycleStatus:
      row.lifecycle_status ?? (row.approved_at ? 'active' : 'pending'),
    complianceScore: row.compliance_score,
    cameras: row.camera_uuids?.length ?? 0,
    thumbnail: row.thumbnail ?? undefined,
    noiDaysRemaining: row.noi_days_remaining ?? 0,
    noiTotalDays: row.noi_total_days ?? 0,
    projectManager: row.project_manager ?? undefined,
    phone: row.phone ?? undefined,
    startDate: row.start_date ?? undefined,
    estimatedCompletion: row.estimated_completion ?? undefined,
    lastInspection: row.last_inspection ?? undefined,
    siteContactName: row.site_contact_name ?? undefined,
    siteContactPhone: row.site_contact_phone ?? undefined,
    siteContactEmail: row.site_contact_email ?? undefined,
    publicSlug: row.public_slug ?? undefined,
    needsReview: row.needs_review ?? false,
    reviewRequestedAt: row.review_requested_at ?? undefined,
    approvedAt: row.approved_at ?? undefined,
    metadata: row.metadata ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function toDashboardCamera(row: BackendCameraRow): Camera {
  return {
    id: row.id,
    siteId: row.site_id,
    name: row.name,
    location: row.location ?? '',
    status: row.status,
    streamUrl: row.CameraLink?.trim() ? row.CameraLink.trim() : undefined,
    thumbnailUrl: row.thumbnail_url ?? undefined,
    providerType: row.provider_type ?? undefined,
    networkHost: row.network_host ?? undefined,
    networkPort: row.network_port ?? null,
    logicalChannel: row.logical_channel ?? null,
    snapshotMethod: row.snapshot_method ?? undefined,
    streamProtocol: row.stream_protocol ?? undefined,
    liveRelayEnabled: row.live_relay_enabled ?? false,
    supportsSnapshot: row.supports_snapshot ?? undefined,
    supportsPtz: row.supports_ptz ?? undefined,
    credentialSecretRef: row.credential_secret_ref ?? undefined,
    lastSnapshotAt: row.last_snapshot_at ?? null,
    lastSnapshotStatus: row.last_snapshot_status ?? null,
    lastActive: row.last_active ?? row.created_at,
    complianceStatus: normalizeSiteStatus(row.compliance_status),
    createdAt: row.created_at,
  }
}

function toDashboardAlert(row: BackendAlertRow): Alert {
  return {
    id: row.id,
    siteId: row.site_id,
    cameraId: row.camera_id ?? undefined,
    type: normalizeAlertType(row.type),
    severity: row.severity,
    title: row.title,
    description: row.description ?? '',
    status: normalizeAlertStatus(row.status),
    imageUrl: row.image_url ?? undefined,
    createdAt: row.created_at,
  }
}

function toDashboardComplianceEvent(
  row: BackendComplianceEventRow,
): ComplianceEvent {
  return {
    id: row.id,
    siteId: row.site_id,
    type: normalizeComplianceEventType(row.type),
    title: row.title,
    description: row.description ?? '',
    status: normalizeComplianceEventStatus(row.status),
    timestamp: row.event_time,
  }
}

function toDashboardReport(row: BackendReportRow): Report {
  return {
    id: row.id,
    siteId: row.site_id,
    initiatedByUserId: row.initiated_by_user_id ?? undefined,
    assignedInspectorUserId: row.assigned_inspector_user_id ?? undefined,
    name: row.name,
    type: normalizeReportType(row.type),
    format: normalizeReportFormat(row.format),
    fileUrl: row.report_path ?? undefined,
    size: row.file_size ?? undefined,
    generatedAt: row.generated_at,
    workflowStatus: row.workflow_status ?? undefined,
    submittedAt: row.submitted_at ?? undefined,
    reviewedAt: row.reviewed_at ?? undefined,
    reviewedByUserId: row.reviewed_by_user_id ?? undefined,
    finalizedAt: row.finalized_at ?? undefined,
    publishedAt: row.published_at ?? undefined,
    isPublished: Boolean(row.published_at),
    metadata: row.metadata ?? undefined,
  }
}

function toDashboardPhoto(row: BackendPhotoRow): Photo {
  return {
    id: row.id,
    siteId: row.site_id,
    cameraId: row.camera_id ?? undefined,
    url: row.url,
    caption: row.caption ?? undefined,
    takenAt: row.taken_at,
  }
}

function toDashboardUser(row: BackendUserRow): User {
  const firstName = row.first_name.trim()
  const lastName = row.last_name.trim()
  const fullName = `${firstName} ${lastName}`.trim()

  return {
    id: row.uuid,
    email: row.email,
    name: fullName || row.email,
    role: mapBackendPrivilegeToRole(row.privilege),
    accountStatus:
      row.account_status ?? (row.disabled_at ? 'disabled' : 'active'),
    companyId: row.company_id?.trim() || undefined,
    createdAt: row.created_at,
    assignedSiteIds: normalizeAssignedSiteIds(row.sites_assigned),
    disabledAt: row.disabled_at ?? null,
  }
}

function toDashboardCompany(row: BackendCompanyRow): Company {
  return {
    id: row.id,
    name: row.name,
    reviewStatus: row.review_status ?? undefined,
    contactName: row.contact_name ?? undefined,
    contactEmail: row.contact_email ?? undefined,
    contactPhone: row.contact_phone ?? undefined,
    metadata: row.metadata ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export class ApiClientError extends Error {
  constructor(
    message: string,
    public statusCode = 500,
    public code = 'UNKNOWN_ERROR',
  ) {
    super(message)
    this.name = 'ApiClientError'
  }
}

// Shared fetch wrapper keeps browser requests aligned with the backend route
// contract: same-origin cookies, `{ data }` payloads, and JSON error bodies.
async function fetchApi<T>(
  endpoint: string,
  options?: RequestInit,
): Promise<T> {
  try {
    const response = await fetchWithSessionRefresh(`${API_BASE_URL}${endpoint}`, {
      ...options,
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
    })

    const payload = await response.json().catch(() => ({}))

    if (!response.ok) {
      throw new ApiClientError(
        getApiErrorMessage(payload) || 'An error occurred',
        response.status,
        'API_ERROR',
      )
    }

    return extractApiData<T>(payload)
  } catch (error) {
    if (error instanceof ApiClientError) {
      throw error
    }

    throw new ApiClientError(
      error instanceof Error ? error.message : 'Network error',
      500,
      'NETWORK_ERROR',
    )
  }
}

const sitesApi = {
  getAll: async (): Promise<Site[]> => {
    const rows = await fetchApi<BackendSiteRow[]>('/sites')
    return rows.map(toDashboardSite)
  },

  getById: async (id: string): Promise<Site | undefined> => {
    try {
      const row = await fetchApi<BackendSiteRow>(`/sites/${id}`)
      return toDashboardSite(row)
    } catch (error) {
      if (error instanceof ApiClientError && error.statusCode === 404) {
        return undefined
      }
      throw error
    }
  },

  getAssignedUsers: async (id: string): Promise<User[]> => {
    const rows = await fetchApi<BackendUserRow[]>(`/sites/${id}/users`)
    return rows.map(toDashboardUser)
  },

  create: async (input: CreateSiteInput): Promise<Site> => {
    const row = await fetchApi<BackendSiteRow>('/sites', {
      method: 'POST',
      body: JSON.stringify({
        company_id: input.companyId?.trim() || undefined,
        name: input.name,
        location: input.location?.trim() || null,
        status: 'pending',
        compliance_score: 0,
        project_manager: input.projectManager?.trim() || input.contactName?.trim() || null,
        phone: input.phone?.trim() || input.contactPhone?.trim() || null,
        start_date: input.startDate || null,
        estimated_completion: input.estimatedCompletion || null,
        site_contact_name: input.contactName?.trim() || null,
        site_contact_email: input.contactEmail?.trim() || null,
        site_contact_phone:
          input.contactPhone?.trim() || input.phone?.trim() || null,
        metadata:
          input.description?.trim() || input.metadata
            ? {
                ...(input.metadata ?? {}),
                ...(input.description?.trim()
                  ? { description: input.description.trim() }
                  : {}),
              }
            : undefined,
      }),
    })

    return toDashboardSite(row)
  },
}

const camerasApi = {
  getAll: async (): Promise<Camera[]> => {
    const rows = await fetchApi<BackendCameraRow[]>('/cameras')
    return rows.map(toDashboardCamera)
  },

  getBySiteId: async (siteId: string): Promise<Camera[]> => {
    const rows = await fetchApi<BackendCameraRow[]>(
      `/cameras?site_id=${encodeURIComponent(siteId)}`,
    )
    return rows.map(toDashboardCamera)
  },
}

const alertsApi = {
  getAll: async (): Promise<Alert[]> => {
    const rows = await fetchApi<BackendAlertRow[]>('/alerts')
    return rows.map(toDashboardAlert)
  },

  getBySiteId: async (siteId: string): Promise<Alert[]> => {
    const rows = await fetchApi<BackendAlertRow[]>(
      `/alerts?site_id=${encodeURIComponent(siteId)}`,
    )
    return rows.map(toDashboardAlert)
  },
}

const complianceApi = {
  getEventsBySiteId: async (siteId: string): Promise<ComplianceEvent[]> => {
    const rows = await fetchApi<BackendComplianceEventRow[]>(
      `/compliance-events?site_id=${encodeURIComponent(siteId)}`,
    )
    return rows.map(toDashboardComplianceEvent)
  },
}

const reportsApi = {
  getAll: async (): Promise<Report[]> => {
    const rows = await fetchApi<BackendReportRow[]>('/reports')
    return rows.map(toDashboardReport)
  },

  getById: async (id: string): Promise<Report | undefined> => {
    try {
      const row = await fetchApi<BackendReportRow>(`/reports/${id}`)
      return toDashboardReport(row)
    } catch (error) {
      if (error instanceof ApiClientError && error.statusCode === 404) {
        return undefined
      }
      throw error
    }
  },

  getBySiteId: async (siteId: string): Promise<Report[]> => {
    const rows = await fetchApi<BackendReportRow[]>(
      `/reports?site_id=${encodeURIComponent(siteId)}`,
    )
    return rows.map(toDashboardReport)
  },
}

const photosApi = {
  getBySiteId: async (siteId: string): Promise<Photo[]> => {
    const rows = await fetchApi<BackendPhotoRow[]>(
      `/photos?site_id=${encodeURIComponent(siteId)}`,
    )
    return rows.map(toDashboardPhoto)
  },
}

const usersApi = {
  getAll: async (): Promise<User[]> => {
    const rows = await fetchApi<BackendUserRow[]>('/users')
    return rows.map(toDashboardUser)
  },

  getByRole: async (role: UserRole): Promise<User[]> => {
    const users = await usersApi.getAll()
    return users.filter((user) => user.role === role)
  },
}

const companiesApi = {
  getAll: async (): Promise<Company[]> => {
    const rows = await fetchApi<BackendCompanyRow[]>('/companies')
    return rows.map(toDashboardCompany)
  },
}

const assignmentsApi = {
  getUserJobSiteAssignments: async (): Promise<UserJobSiteAssignment[]> => {
    if (USE_MOCK_ASSIGNMENTS) {
      return mockUserJobSiteAssignments
    }

    const response = await fetchApi<UserJobSiteAssignment[]>(
      '/assignments/user-job-sites',
    )
    return response
  },

  getCameraJobSiteAssignments: async (): Promise<CameraSiteAssignment[]> => {
    if (USE_MOCK_ASSIGNMENTS) {
      return mockCameraSiteAssignments
    }

    const response = await fetchApi<CameraSiteAssignment[]>(
      '/assignments/camera-job-sites',
    )
    return response
  },

  getSitePublicLinks: async (): Promise<SitePublicLink[]> => {
    if (USE_MOCK_ASSIGNMENTS) {
      return mockSitePublicLinks
    }

    const response = await fetchApi<SitePublicLink[]>(
      '/assignments/site-public-links',
    )
    return response
  },
}

const dashboardApi = {
  getMetrics: async (): Promise<DashboardMetrics> => {
    if (USE_MOCK_DASHBOARD_METRICS) {
      return mockApi.getDashboardMetrics()
    }

    return fetchApi<DashboardMetrics>('/dashboard/metrics')
  },
}

/**
 * Main API client for dashboard pages.
 *
 * Supported modules adapt backend payloads into the existing frontend type
 * system so UI refactors can proceed without rewriting every page at once.
 */
export const apiClient = {
  users: usersApi,
  companies: companiesApi,
  assignments: assignmentsApi,
  sites: sitesApi,
  cameras: camerasApi,
  alerts: alertsApi,
  compliance: complianceApi,
  reports: reportsApi,
  photos: photosApi,
  dashboard: dashboardApi,
}

export type { ApiResponse }
