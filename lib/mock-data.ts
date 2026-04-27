/**
 * Mock Data for Development
 *
 * This file contains all mock data used throughout the application.
 * When backend is ready, replace imports from this file with actual API calls.
 *
 * BACKEND-MOCK: This module intentionally emulates backend responses and
 * mutable state for frontend demo/testing flows.
 *
 * TODO: Replace with API calls when backend is implemented
 */

import type {
  Site,
  CreateSiteInput,
  Camera,
  Alert,
  ComplianceEvent,
  Report,
  Photo,
  DashboardMetrics,
  User,
  UserJobSiteAssignment,
  UserSiteAssignment,
  CameraSiteAssignment,
  SitePublicLink,
} from '@/types'

// Auth-only extension for demo login credentials in frontend-only mode.
interface MockAuthUser extends User {
  password: string
}

// ============================================================================
// Mock Authentication and Assignment Data
// ============================================================================

export const mockAuthUsers: MockAuthUser[] = [
  {
    id: 'user-super-admin-1',
    email: 'superadmin@jtswppp.com',
    name: 'Sydney Super Admin',
    role: 'super_admin',
    companyId: 'platform',
    password: 'Password123!',
    createdAt: '2024-11-15T00:00:00Z',
    lastLogin: '2026-02-17T08:05:00Z',
  },
  {
    id: 'user-admin-1',
    email: 'admin@jtswppp.com',
    name: 'Avery Admin',
    role: 'admin',
    companyId: 'company-1',
    password: 'Password123!',
    createdAt: '2025-01-10T00:00:00Z',
    lastLogin: '2026-02-15T08:15:00Z',
  },
  {
    id: 'user-inspector-1',
    email: 'inspector@jtswppp.com',
    name: 'Iris Inspector',
    role: 'inspector',
    companyId: 'company-1',
    password: 'Password123!',
    createdAt: '2025-04-01T00:00:00Z',
    lastLogin: '2026-02-15T08:25:00Z',
  },
  {
    id: 'user-gc-1',
    email: 'gc@jtswppp.com',
    name: 'Glen Contractor',
    role: 'general_contractor',
    companyId: 'company-1',
    password: 'Password123!',
    createdAt: '2025-06-20T00:00:00Z',
    lastLogin: '2026-02-15T08:30:00Z',
  },
]

// Canonical dataset for User_JobSite many-to-many assignments.
export const mockUserJobSiteAssignments: UserJobSiteAssignment[] = [
  {
    userId: 'user-admin-1',
    siteId: '1',
    assignedAt: '2025-03-15T00:00:00Z',
    assignedBy: 'user-super-admin-1',
  },
  {
    userId: 'user-admin-1',
    siteId: '2',
    assignedAt: '2025-06-01T00:00:00Z',
    assignedBy: 'user-super-admin-1',
  },
  {
    userId: 'user-inspector-1',
    siteId: '1',
    assignedAt: '2025-05-01T00:00:00Z',
    assignedBy: 'user-admin-1',
  },
  {
    userId: 'user-inspector-1',
    siteId: '3',
    assignedAt: '2025-08-12T00:00:00Z',
    assignedBy: 'user-admin-1',
  },
  {
    userId: 'user-gc-1',
    siteId: '2',
    assignedAt: '2025-06-25T00:00:00Z',
    assignedBy: 'user-admin-1',
  },
  {
    userId: 'user-gc-1',
    siteId: '4',
    assignedAt: '2025-07-10T00:00:00Z',
    assignedBy: 'user-admin-1',
  },
]

// Backward-compatible alias while existing code transitions to new naming.
export const mockUserSiteAssignments: UserSiteAssignment[] =
  mockUserJobSiteAssignments

// Admin-managed camera-to-site relationship for upcoming assignment UI.
export const mockCameraSiteAssignments: CameraSiteAssignment[] = [
  {
    cameraId: '1',
    siteId: '1',
    assignedAt: '2025-03-15T00:00:00Z',
    assignedBy: 'user-admin-1',
  },
  {
    cameraId: '2',
    siteId: '1',
    assignedAt: '2025-03-15T00:00:00Z',
    assignedBy: 'user-admin-1',
  },
  {
    cameraId: '3',
    siteId: '3',
    assignedAt: '2025-08-10T00:00:00Z',
    assignedBy: 'user-admin-1',
  },
  {
    cameraId: '4',
    siteId: '2',
    assignedAt: '2025-06-01T00:00:00Z',
    assignedBy: 'user-admin-1',
  },
  {
    cameraId: '5',
    siteId: '3',
    assignedAt: '2025-08-10T00:00:00Z',
    assignedBy: 'user-admin-1',
  },
  {
    cameraId: '6',
    siteId: '4',
    assignedAt: '2025-01-05T00:00:00Z',
    assignedBy: 'user-admin-1',
  },
]

// Contractor-facing public report link status per site.
export const mockSitePublicLinks: SitePublicLink[] = [
  {
    siteId: '1',
    slug: 'downtown-plaza-weekly',
    enabled: true,
    updatedAt: '2026-02-10T00:00:00Z',
  },
  {
    siteId: '2',
    slug: 'riverside-phase-2-weekly',
    enabled: false,
    updatedAt: '2026-02-11T00:00:00Z',
  },
  {
    siteId: '3',
    slug: 'tech-park-office-weekly',
    enabled: true,
    updatedAt: '2026-02-12T00:00:00Z',
  },
  {
    siteId: '4',
    slug: 'westside-retail-weekly',
    enabled: true,
    updatedAt: '2026-02-13T00:00:00Z',
  },
  {
    siteId: '5',
    slug: 'harbor-view-weekly',
    enabled: false,
    updatedAt: '2026-02-14T00:00:00Z',
  },
]

// ============================================================================
// Mock Sites Data
// ============================================================================

export const mockSites: Site[] = [
  {
    id: '1',
    companyId: 'company-1',
    name: 'Downtown Plaza Construction',
    location: '123 Main St, Austin, TX',
    status: 'compliant',
    complianceScore: 98,
    cameras: 6,
    thumbnail: '/construction-site-camera-view-north-entrance-with-.jpg',
    noiDaysRemaining: 287,
    noiTotalDays: 365,
    projectManager: 'Sarah Johnson',
    phone: '(512) 555-0123',
    startDate: 'March 15, 2025',
    estimatedCompletion: 'December 2026',
    lastInspection: 'January 16, 2026 at 2:30 PM',
    createdAt: '2025-03-15T00:00:00Z',
    updatedAt: '2026-01-16T14:30:00Z',
  },
  {
    id: '2',
    companyId: 'company-1',
    name: 'Riverside Apartments Phase 2',
    location: '456 River Rd, Austin, TX',
    status: 'compliant',
    complianceScore: 95,
    cameras: 4,
    thumbnail: '/construction-site-camera-view-east-perimeter-fence.jpg',
    noiDaysRemaining: 145,
    noiTotalDays: 365,
    createdAt: '2025-06-01T00:00:00Z',
    updatedAt: '2026-01-16T14:30:00Z',
  },
  {
    id: '3',
    companyId: 'company-1',
    name: 'Tech Park Office Complex',
    location: '789 Innovation Blvd, Austin, TX',
    status: 'non-compliant',
    complianceScore: 72,
    cameras: 8,
    thumbnail: '/construction-site-storm-drain-protected.jpg',
    noiDaysRemaining: 52,
    noiTotalDays: 365,
    createdAt: '2025-08-10T00:00:00Z',
    updatedAt: '2026-01-16T14:30:00Z',
  },
  {
    id: '4',
    companyId: 'company-1',
    name: 'Westside Retail Center',
    location: '321 Commerce Dr, Austin, TX',
    status: 'compliant',
    complianceScore: 99,
    cameras: 5,
    thumbnail: '/construction-site-loading-area-camera-view.jpg',
    noiDaysRemaining: 365,
    noiTotalDays: 365,
    createdAt: '2025-01-05T00:00:00Z',
    updatedAt: '2026-01-16T14:30:00Z',
  },
  {
    id: '5',
    companyId: 'company-1',
    name: 'Harbor View Condos',
    location: '555 Waterfront Way, Austin, TX',
    status: 'warning',
    complianceScore: 85,
    cameras: 6,
    thumbnail: '/construction-site-south-gate-entrance-camera.jpg',
    noiDaysRemaining: 210,
    noiTotalDays: 365,
    createdAt: '2025-04-20T00:00:00Z',
    updatedAt: '2026-01-16T14:30:00Z',
  },
]

// ============================================================================
// Mock Cameras Data
// ============================================================================

export const mockCameras: Camera[] = [
  {
    id: '1',
    siteId: '1',
    name: 'North Entrance',
    location: 'North gate entrance',
    status: 'online',
    thumbnailUrl: '/construction-site-camera-view-north-entrance-with-.jpg',
    lastActive: '2026-01-16T14:32:15Z',
    complianceStatus: 'compliant',
    createdAt: '2025-03-15T00:00:00Z',
  },
  {
    id: '2',
    siteId: '1',
    name: 'East Perimeter',
    location: 'East perimeter fence',
    status: 'online',
    thumbnailUrl: '/construction-site-camera-view-east-perimeter-fence.jpg',
    lastActive: '2026-01-16T14:32:18Z',
    complianceStatus: 'compliant',
    createdAt: '2025-03-15T00:00:00Z',
  },
  {
    id: '3',
    siteId: '3',
    name: 'Storm Drain A',
    location: 'Main storm drain monitoring point',
    status: 'online',
    thumbnailUrl: '/construction-site-camera-view-storm-drain-with-sed.jpg',
    lastActive: '2026-01-16T14:32:12Z',
    complianceStatus: 'non-compliant',
    createdAt: '2025-08-10T00:00:00Z',
  },
  {
    id: '4',
    siteId: '2',
    name: 'BMP Station 1',
    location: 'Primary erosion control station',
    status: 'online',
    thumbnailUrl: '/construction-site-bmp-erosion-control-station.jpg',
    lastActive: '2026-01-16T14:32:20Z',
    complianceStatus: 'compliant',
    createdAt: '2025-06-01T00:00:00Z',
  },
  {
    id: '5',
    siteId: '3',
    name: 'Loading Area',
    location: 'Material loading zone',
    status: 'online',
    thumbnailUrl: '/construction-site-loading-area-camera-view.jpg',
    lastActive: '2026-01-16T14:32:22Z',
    complianceStatus: 'warning',
    createdAt: '2025-08-10T00:00:00Z',
  },
  {
    id: '6',
    siteId: '4',
    name: 'South Gate',
    location: 'South entrance',
    status: 'online',
    thumbnailUrl: '/construction-site-south-gate-entrance-camera.jpg',
    lastActive: '2026-01-16T14:32:25Z',
    complianceStatus: 'compliant',
    createdAt: '2025-01-05T00:00:00Z',
  },
]

// ============================================================================
// Mock Alerts Data
// ============================================================================

export const mockAlerts: Alert[] = [
  {
    id: '1',
    siteId: '3',
    cameraId: '3',
    type: 'sediment',
    severity: 'high',
    title: 'Sediment Runoff Detected',
    description:
      'AI detected sediment runoff near storm drain at Tech Park Office Complex. Immediate action required.',
    status: 'active',
    imageUrl: '/construction-site-sediment-runoff-storm-drain.jpg',
    createdAt: '2026-01-16T13:45:00Z',
  },
  {
    id: '2',
    siteId: '3',
    cameraId: '5',
    type: 'debris',
    severity: 'medium',
    title: 'Construction Debris Near Drain',
    description: 'Construction debris detected in restricted area.',
    status: 'active',
    imageUrl: '/construction-site-debris-near-drain.jpg',
    createdAt: '2026-01-16T11:20:00Z',
  },
  {
    id: '3',
    siteId: '5',
    type: 'erosion',
    severity: 'low',
    title: 'Minor Erosion Barrier Wear',
    description: 'Erosion control barrier showing signs of wear at Harbor View Condos.',
    status: 'acknowledged',
    imageUrl: '/construction-site-erosion-control-barrier-worn.jpg',
    createdAt: '2026-01-16T09:15:00Z',
  },
  {
    id: '4',
    siteId: '1',
    cameraId: '2',
    type: 'debris',
    severity: 'low',
    title: 'Debris Cleared',
    description: 'Construction debris was detected and cleared within 30 minutes.',
    status: 'resolved',
    createdAt: '2026-01-15T15:45:00Z',
    resolvedAt: '2026-01-15T16:15:00Z',
    resolvedBy: 'Site Crew',
  },
]

// ============================================================================
// Mock Compliance Timeline Data
// ============================================================================

export const mockComplianceEvents: ComplianceEvent[] = [
  {
    id: '1',
    siteId: '1',
    type: 'inspection',
    title: 'Routine AI Inspection',
    description: 'All BMPs functioning properly. No violations detected.',
    status: 'compliant',
    timestamp: '2026-01-16T14:30:00Z',
  },
  {
    id: '2',
    siteId: '1',
    type: 'inspection',
    title: 'Routine AI Inspection',
    description: 'Minor sediment accumulation near drain. Auto-resolved.',
    status: 'compliant',
    timestamp: '2026-01-16T10:15:00Z',
  },
  {
    id: '3',
    siteId: '1',
    type: 'alert',
    title: 'Debris Near Storm Drain',
    description: 'Construction debris detected. Cleared by crew within 30 minutes.',
    status: 'resolved',
    timestamp: '2026-01-15T15:45:00Z',
  },
  {
    id: '4',
    siteId: '1',
    type: 'inspection',
    title: 'Routine AI Inspection',
    description: 'All systems operating within compliance thresholds.',
    status: 'compliant',
    timestamp: '2026-01-15T14:30:00Z',
  },
  {
    id: '5',
    siteId: '1',
    type: 'report',
    title: 'Weekly Compliance Report Generated',
    description: 'Report available for download.',
    status: 'info',
    timestamp: '2026-01-13T08:00:00Z',
  },
]

// ============================================================================
// Mock Reports Data
// ============================================================================

export const mockReports: Report[] = [
  {
    id: '1',
    siteId: '1',
    name: 'Weekly Report - Jan 13, 2026',
    type: 'weekly',
    format: 'pdf',
    size: '2.4 MB',
    generatedAt: '2026-01-13T08:00:00Z',
  },
  {
    id: '2',
    siteId: '1',
    name: 'Weekly Report - Jan 6, 2026',
    type: 'weekly',
    format: 'pdf',
    size: '2.1 MB',
    generatedAt: '2026-01-06T08:00:00Z',
  },
  {
    id: '3',
    siteId: '1',
    name: 'Monthly Summary - December 2025',
    type: 'monthly',
    format: 'pdf',
    size: '5.8 MB',
    generatedAt: '2026-01-01T08:00:00Z',
  },
  {
    id: '4',
    siteId: '1',
    name: 'Weekly Report - Dec 30, 2025',
    type: 'weekly',
    format: 'pdf',
    size: '2.3 MB',
    generatedAt: '2025-12-30T08:00:00Z',
  },
]

// ============================================================================
// Mock Photos Data
// ============================================================================

export const mockPhotos: Photo[] = [
  {
    id: '1',
    siteId: '1',
    url: '/construction-site-north-entrance-sediment-control.jpg',
    caption: 'North Entrance - Jan 16',
    takenAt: '2026-01-16T12:00:00Z',
  },
  {
    id: '2',
    siteId: '1',
    url: '/construction-site-bmp-erosion-barrier.jpg',
    caption: 'BMP Station 1 - Jan 16',
    takenAt: '2026-01-16T12:15:00Z',
  },
  {
    id: '3',
    siteId: '1',
    url: '/construction-site-storm-drain-protected.jpg',
    caption: 'Storm Drain A - Jan 16',
    takenAt: '2026-01-16T12:30:00Z',
  },
  {
    id: '4',
    siteId: '1',
    url: '/construction-site-perimeter-fence.jpg',
    caption: 'East Perimeter - Jan 15',
    takenAt: '2026-01-15T14:00:00Z',
  },
]

// ============================================================================
// Mock Dashboard Metrics
// ============================================================================

export const mockDashboardMetrics: DashboardMetrics = {
  totalSites: 5,
  activeSites: 5,
  totalAlerts: 3,
  criticalAlerts: 1,
  avgComplianceScore: 89.8,
  totalCameras: 29,
  activeCameras: 29,
}

// ============================================================================
// Helper Functions to Simulate API Calls
// ============================================================================

/**
 * Simulates an API delay
 */
const simulateDelay = (ms: number = 500) =>
  new Promise((resolve) => setTimeout(resolve, ms))

// BACKEND-MOCK: default image used for newly created demo sites so live-site cards
// always render a camera thumbnail in frontend-only mode.
const DEFAULT_NEW_SITE_THUMBNAIL =
  '/construction-site-camera-view-east-perimeter-fence.jpg'

function getNextMockSiteId(): string {
  const numericIds = mockSites
    .map((site) => Number.parseInt(site.id, 10))
    .filter((siteId) => !Number.isNaN(siteId))

  if (numericIds.length === 0) {
    return '1'
  }

  return String(Math.max(...numericIds) + 1)
}

/**
 * Mock auth functions for frontend-only session development.
 */
export const mockAuthApi = {
  login: async (
    email: string,
    password: string
  ): Promise<User | null> => {
    await simulateDelay()
    const normalizedEmail = email.trim().toLowerCase()
    // Trim password for demo login ergonomics to avoid copy/paste whitespace issues.
    const normalizedPassword = password.trim()
    const user = mockAuthUsers.find(
      (entry) =>
        entry.email.toLowerCase() === normalizedEmail &&
        entry.password === normalizedPassword
    )

    if (!user) {
      return null
    }

    // Return a password-free user object to keep session payload safe.
    const { password: _password, ...safeUser } = user
    return safeUser
  },

  getAssignedSiteIds: async (userId: string): Promise<string[]> => {
    await simulateDelay()
    return mockUserJobSiteAssignments
      .filter((assignment) => assignment.userId === userId)
      .map((assignment) => assignment.siteId)
  },
}

/**
 * Mock API functions that simulate backend calls
 * Replace these with actual API calls when backend is ready
 */

export const mockApi = {
  // Sites
  getSites: async (): Promise<Site[]> => {
    await simulateDelay()
    return mockSites
  },

  getSiteById: async (id: string): Promise<Site | undefined> => {
    await simulateDelay()
    return mockSites.find((site) => site.id === id)
  },

  createSite: async (input: CreateSiteInput): Promise<Site> => {
    await simulateDelay()

    const timestamp = new Date().toISOString()
    const createdSite: Site = {
      id: getNextMockSiteId(),
      companyId: 'company-1',
      name: input.name,
      location: input.location ?? 'Address pending',
      status: 'pending',
      lifecycleStatus: 'pending',
      complianceScore: 0,
      cameras: 0,
      thumbnail: DEFAULT_NEW_SITE_THUMBNAIL,
      noiDaysRemaining: 365,
      noiTotalDays: 365,
      projectManager: input.projectManager || input.contactName,
      phone: input.phone,
      startDate: input.startDate,
      estimatedCompletion: input.estimatedCompletion,
      createdAt: timestamp,
      updatedAt: timestamp,
    }

    // TODO (BACKEND-WIRE): replace local mutation with persisted POST /sites response.
    // Frontend-only mutable store for site creation until POST /sites is available.
    mockSites.push(createdSite)
    return createdSite
  },

  // Cameras
  getCameras: async (): Promise<Camera[]> => {
    await simulateDelay()
    return mockCameras
  },

  getCamerasBySiteId: async (siteId: string): Promise<Camera[]> => {
    await simulateDelay()
    return mockCameras.filter((camera) => camera.siteId === siteId)
  },

  // Alerts
  getAlerts: async (): Promise<Alert[]> => {
    await simulateDelay()
    return mockAlerts
  },

  getAlertsBySiteId: async (siteId: string): Promise<Alert[]> => {
    await simulateDelay()
    return mockAlerts.filter((alert) => alert.siteId === siteId)
  },

  // Compliance Events
  getComplianceEvents: async (siteId: string): Promise<ComplianceEvent[]> => {
    await simulateDelay()
    return mockComplianceEvents.filter((event) => event.siteId === siteId)
  },

  // Reports
  getAllReports: async (): Promise<Report[]> => {
    await simulateDelay()
    return mockReports
  },

  getReports: async (siteId: string): Promise<Report[]> => {
    await simulateDelay()
    return mockReports.filter((report) => report.siteId === siteId)
  },

  // Photos
  getPhotos: async (siteId: string): Promise<Photo[]> => {
    await simulateDelay()
    return mockPhotos.filter((photo) => photo.siteId === siteId)
  },

  // Dashboard
  getDashboardMetrics: async (): Promise<DashboardMetrics> => {
    await simulateDelay()
    return mockDashboardMetrics
  },
}
