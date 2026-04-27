import { hasPermission, type PermissionKey } from '@/lib/auth/permissions'
import type {
  Camera,
  Report,
  SessionUser,
  Site,
  UserRole,
} from '@/types'

// Roles with global site visibility (no assignment filter applied).
const UNRESTRICTED_SITE_ROLES: UserRole[] = ['super_admin', 'admin']

// Centralizes the bypass for site scoping so list/detail helpers stay consistent.
function hasUnrestrictedSiteAccess(role: UserRole): boolean {
  return UNRESTRICTED_SITE_ROLES.includes(role)
}

// Returns site IDs the current user should be able to see in UI state.
export function getAccessibleSiteIds(
  user: SessionUser,
  allSiteIds: string[]
): string[] {
  if (hasUnrestrictedSiteAccess(user.role)) {
    return allSiteIds
  }

  return allSiteIds.filter((siteId) => user.assignedSiteIds.includes(siteId))
}

// Single-site check used by route guards and details pages.
export function canAccessSite(user: SessionUser, siteId: string): boolean {
  if (hasUnrestrictedSiteAccess(user.role)) {
    return true
  }
  return user.assignedSiteIds.includes(siteId)
}

// Shared filter to scope site lists for inspector/GC users.
export function filterSitesForUser(sites: Site[], user: SessionUser): Site[] {
  return sites.filter((site) => canAccessSite(user, site.id))
}

// Shared filter to scope camera views by accessible site membership.
export function filterCamerasForUser(
  cameras: Camera[],
  user: SessionUser
): Camera[] {
  return cameras.filter((camera) => canAccessSite(user, camera.siteId))
}

// Shared filter to scope report views/download lists by accessible site.
export function filterReportsForUser(
  reports: Report[],
  user: SessionUser
): Report[] {
  return reports.filter((report) => canAccessSite(user, report.siteId))
}

// Determines which user roles an actor can assign to job sites in UI forms.
export function getAssignableUserRoles(actorRole: UserRole): UserRole[] {
  if (actorRole === 'super_admin') {
    return ['admin', 'inspector', 'general_contractor']
  }
  if (actorRole === 'admin') {
    return ['inspector', 'general_contractor']
  }
  return []
}

// Determines if actor can manage a target user role in admin management UIs.
export function canManageTargetRole(
  actorRole: UserRole,
  targetRole: UserRole
): boolean {
  if (actorRole === 'super_admin') {
    return targetRole !== 'super_admin'
  }
  if (actorRole === 'admin') {
    return targetRole === 'inspector' || targetRole === 'general_contractor'
  }
  return false
}

interface DashboardPermissionRule {
  pattern: RegExp
  permission: PermissionKey
}

// Optional route-to-permission map for upcoming dashboard page gating.
const DASHBOARD_PERMISSION_RULES: DashboardPermissionRule[] = [
  { pattern: /^\/dashboard\/jobsites/, permission: 'view_assigned_job_sites' },
  { pattern: /^\/dashboard\/management/, permission: 'manage_users' },
  { pattern: /^\/dashboard\/pending/, permission: 'view_pending_job_sites' },
  { pattern: /^\/dashboard\/inspect/, permission: 'initiate_inspections' },
  { pattern: /^\/dashboard\/team/, permission: 'manage_users' },
  { pattern: /^\/dashboard\/super-admin/, permission: 'manage_admin_users' },
  { pattern: /^\/dashboard\/assignments/, permission: 'assign_job_site_to_user' },
  { pattern: /^\/dashboard\/manage-team/, permission: 'manage_users' },
  { pattern: /^\/dashboard\/new-project/, permission: 'create_job_sites' },
  { pattern: /^\/dashboard\/settings/, permission: 'manage_own_account' },
  { pattern: /^\/dashboard\/sites/, permission: 'view_assigned_job_sites' },
  { pattern: /^\/dashboard\/alerts/, permission: 'view_assigned_job_sites' },
  { pattern: /^\/dashboard\/compliance/, permission: 'view_reports' },
  { pattern: /^\/dashboard\/security-logs/, permission: 'manage_cameras' },
  { pattern: /^\/dashboard\/cameras/, permission: 'manage_cameras' },
  { pattern: /^\/dashboard\/reports/, permission: 'view_reports' },
]

// Route-level permission evaluator used by future guard wrappers.
export function canAccessDashboardPath(role: UserRole, path: string): boolean {
  const matchedRule = DASHBOARD_PERMISSION_RULES.find((rule) =>
    rule.pattern.test(path)
  )

  if (!matchedRule) {
    return true
  }

  return hasPermission(role, matchedRule.permission)
}
