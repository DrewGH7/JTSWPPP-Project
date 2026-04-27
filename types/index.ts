/**
 * Core Type Definitions for JT SWPPP Platform
 * These types define the data structures used throughout the application.
 * Update these interfaces as your backend API is developed.
 */

// ============================================================================
// User & Authentication Types
// ============================================================================

export type UserRole =
  | 'super_admin'
  | 'admin'
  | 'inspector'
  | 'general_contractor'
export type UserAccountStatus = 'pending' | 'active' | 'disabled'

export type JobsiteLifecycleStatus = 'pending' | 'active' | 'archived'
export type ReportWorkflowStatus =
  | 'draft'
  | 'pending_review'
  | 'reviewed'
  | 'finalized'
  | 'cancelled'

export interface User {
  id: string
  email: string
  name: string
  role: UserRole
  accountStatus?: UserAccountStatus
  companyId?: string
  createdAt: string
  lastLogin?: string
  assignedSiteIds?: string[]
  disabledAt?: string | null
}

export interface Company {
  id: string
  name: string
  reviewStatus?: 'pending_review' | 'active' | 'archived'
  contactName?: string | null
  contactEmail?: string | null
  contactPhone?: string | null
  metadata?: Record<string, unknown>
  createdAt: string
  updatedAt: string
}

// Canonical frontend contract for the backend User_JobSite junction table.
export interface UserJobSiteAssignment {
  userId: string
  siteId: string
  assignedAt: string
  assignedBy?: string
}

// Backward-compatible alias for existing imports while new naming rolls out.
export type UserSiteAssignment = UserJobSiteAssignment

// Admin-managed camera to site relationship used by dashboard assignment UIs.
export interface CameraSiteAssignment {
  cameraId: string
  siteId: string
  assignedAt: string
  assignedBy?: string
}

// Public share link metadata for general contractor workflows.
export interface SitePublicLink {
  siteId: string
  slug: string
  enabled: boolean
  updatedAt: string
}

// Session-safe user payload stored in browser storage for client-side gating.
export interface SessionUser {
  id: string
  email: string
  name: string
  firstName?: string
  lastName?: string
  role: UserRole
  companyId?: string
  companyName?: string
  companyPhone?: string
  companyReviewStatus?: 'pending_review' | 'active' | 'archived'
  assignedSiteIds: string[]
}

// Client session shape used by AuthProvider and login flow.
export interface ClientSession {
  user: SessionUser
  remember: boolean
  expiresAt: string
}

// ============================================================================
// Site & Construction Types
// ============================================================================

export type SiteStatus = 'compliant' | 'non-compliant' | 'warning' | 'pending'

export interface Site {
  id: string
  companyId: string
  name: string
  location: string
  status: SiteStatus
  lifecycleStatus?: JobsiteLifecycleStatus
  complianceScore: number // 0-100
  cameras: number
  thumbnail?: string
  noiDaysRemaining: number
  noiTotalDays: number
  projectManager?: string
  phone?: string
  startDate?: string
  estimatedCompletion?: string
  lastInspection?: string
  siteContactName?: string
  siteContactPhone?: string
  siteContactEmail?: string
  publicSlug?: string
  needsReview?: boolean
  reviewRequestedAt?: string
  approvedAt?: string
  metadata?: Record<string, unknown>
  createdAt: string
  updatedAt: string
}

// Frontend contract for site creation payloads used before backend wiring.
export interface CreateSiteInput {
  companyId?: string
  name: string
  location?: string
  description?: string
  projectManager?: string
  phone?: string
  contactName?: string
  contactEmail?: string
  contactPhone?: string
  startDate?: string
  estimatedCompletion?: string
  metadata?: Record<string, unknown>
}

// ============================================================================
// Camera & Video Types
// ============================================================================

export type CameraStatus = 'online' | 'offline' | 'maintenance'
export type CameraProviderType = 'reolink' | 'generic'
export type CameraSnapshotMethod = 'cgi' | 'rtsp_frame' | 'manual'
export type CameraStreamProtocol = 'http' | 'https' | 'rtsp' | 'hls'
export type CameraSnapshotLifecycleStatus = 'idle' | 'captured' | 'failed' | 'pending'

export interface Camera {
  id: string
  siteId: string
  name: string
  location: string
  status: CameraStatus
  streamUrl?: string // Will be populated by backend (Mux/Cloudflare/AWS)
  thumbnailUrl?: string
  providerType?: CameraProviderType
  networkHost?: string
  networkPort?: number | null
  logicalChannel?: number | null
  snapshotMethod?: CameraSnapshotMethod
  streamProtocol?: CameraStreamProtocol
  liveRelayEnabled?: boolean
  supportsSnapshot?: boolean
  supportsPtz?: boolean
  credentialSecretRef?: string
  lastSnapshotAt?: string | null
  lastSnapshotStatus?: CameraSnapshotLifecycleStatus | null
  lastActive: string
  complianceStatus: SiteStatus
  createdAt: string
}

export interface VideoFeed {
  id: string
  cameraId: string
  playbackId?: string // For Mux
  hlsUrl?: string // For HLS streaming
  recordingUrl?: string // For recorded footage
  timestamp: string
}

// ============================================================================
// Alerts & Compliance Types
// ============================================================================

export type AlertSeverity = 'low' | 'medium' | 'high' | 'critical'
export type AlertType =
  | 'debris'
  | 'erosion'
  | 'sediment'
  | 'bmp_failure'
  | 'runoff'
  | 'equipment'
  | 'other'

export interface Alert {
  id: string
  siteId: string
  cameraId?: string
  type: AlertType
  severity: AlertSeverity
  title: string
  description: string
  status: 'active' | 'resolved' | 'acknowledged'
  imageUrl?: string
  videoUrl?: string
  createdAt: string
  resolvedAt?: string
  resolvedBy?: string
}

export interface ComplianceEvent {
  id: string
  siteId: string
  type: 'inspection' | 'alert' | 'report' | 'maintenance'
  title: string
  description: string
  status: SiteStatus | 'info' | 'resolved'
  timestamp: string
  performedBy?: string
}

// ============================================================================
// Reports & Documents Types
// ============================================================================

export type ReportType = 'daily' | 'weekly' | 'monthly' | 'custom'
export type ReportFormat = 'pdf' | 'csv' | 'excel'

export interface Report {
  id: string
  siteId: string
  name: string
  type: ReportType
  format: ReportFormat
  fileUrl?: string // Will be S3/R2 URL from backend
  size?: string // e.g., "2.4 MB"
  generatedAt: string
  generatedBy?: string
  workflowStatus?: ReportWorkflowStatus
  initiatedByUserId?: string
  assignedInspectorUserId?: string
  submittedAt?: string
  reviewedAt?: string
  reviewedByUserId?: string
  finalizedAt?: string
  publishedAt?: string
  isPublished?: boolean
  metadata?: Record<string, unknown>
}

export interface Photo {
  id: string
  siteId: string
  cameraId?: string
  url: string
  thumbnailUrl?: string
  caption?: string
  takenAt: string
  uploadedBy?: string
}

// ============================================================================
// Dashboard & Metrics Types
// ============================================================================

export interface DashboardMetrics {
  totalSites: number
  activeSites: number
  totalAlerts: number
  criticalAlerts: number
  avgComplianceScore: number
  totalCameras: number
  activeCameras: number
}

export interface SiteMetrics {
  siteId: string
  complianceScore: number
  totalInspections: number
  passedInspections: number
  failedInspections: number
  activeAlerts: number
  resolvedAlerts: number
  lastInspectionDate: string
}

// ============================================================================
// API Response Types (for future backend integration)
// ============================================================================

export interface ApiResponse<T> {
  data: T
  success: boolean
  message?: string
  error?: string
}

export interface PaginatedResponse<T> {
  data: T[]
  page: number
  pageSize: number
  totalItems: number
  totalPages: number
}

export interface ApiError {
  message: string
  code: string
  statusCode: number
  details?: Record<string, unknown>
}

// ============================================================================
// Form Types
// ============================================================================

export interface LoginFormData {
  email: string
  password: string
  rememberMe?: boolean
}

export interface SignupFormData {
  name: string
  email: string
  password: string
  confirmPassword: string
  companyName: string
  companyPhone?: string
  phone?: string
}

export interface NewSiteFormData {
  name: string
  location: string
  projectManager: string
  phone: string
  startDate: string
  estimatedCompletion: string
  noiTotalDays: number
}

export interface ContactFormData {
  name: string
  email: string
  company?: string
  phone?: string
  message: string
}
