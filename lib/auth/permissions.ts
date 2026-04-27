import type { UserRole } from '@/types'

// Permission keys used by the frontend for role-based UI gating.
export type PermissionKey =
  | 'manage_admin_users'
  | 'create_admin_users'
  | 'deactivate_admin_users'
  | 'assign_admin_permissions'
  | 'manage_job_site_team'
  | 'manage_users'
  | 'view_security_logs'
  | 'manage_cameras'
  | 'manage_reports'
  | 'manage_job_sites'
  | 'create_job_sites'
  | 'approve_pending_job_sites'
  | 'view_pending_job_sites'
  | 'assign_inspectors'
  | 'initiate_inspections'
  | 'review_assigned_inspections'
  | 'publish_public_reports'
  | 'assign_camera_to_job_site'
  | 'assign_job_site_to_user'
  | 'view_assigned_job_sites'
  | 'view_cameras'
  | 'view_reports'
  | 'manage_own_account'
  | 'create_weekly_inspection_report'
  | 'use_ai_report_generate'
  | 'download_reports'
  | 'manage_public_site_link'

// Strongly typed shape for the per-role permission matrix used by frontend gating helpers.
type RolePermissions = Record<PermissionKey, boolean>

// Central role permission matrix for all dashboard gating decisions.
export const ROLE_PERMISSIONS: Record<UserRole, RolePermissions> = {
  super_admin: {
    manage_admin_users: true,
    create_admin_users: true,
    deactivate_admin_users: true,
    assign_admin_permissions: true,
    manage_job_site_team: true,
    manage_users: true,
    view_security_logs: true,
    manage_cameras: true,
    manage_reports: true,
    manage_job_sites: true,
    create_job_sites: true,
    approve_pending_job_sites: true,
    view_pending_job_sites: true,
    assign_inspectors: true,
    initiate_inspections: true,
    review_assigned_inspections: false,
    publish_public_reports: true,
    assign_camera_to_job_site: true,
    assign_job_site_to_user: true,
    view_assigned_job_sites: true,
    view_cameras: true,
    view_reports: true,
    manage_own_account: true,
    create_weekly_inspection_report: true,
    use_ai_report_generate: true,
    download_reports: true,
    manage_public_site_link: true,
  },
  admin: {
    manage_admin_users: false,
    create_admin_users: false,
    deactivate_admin_users: false,
    assign_admin_permissions: false,
    manage_job_site_team: true,
    manage_users: true,
    view_security_logs: true,
    manage_cameras: true,
    manage_reports: true,
    manage_job_sites: true,
    create_job_sites: true,
    approve_pending_job_sites: true,
    view_pending_job_sites: true,
    assign_inspectors: true,
    initiate_inspections: true,
    review_assigned_inspections: false,
    publish_public_reports: true,
    assign_camera_to_job_site: true,
    assign_job_site_to_user: true,
    view_assigned_job_sites: true,
    view_cameras: true,
    view_reports: true,
    manage_own_account: true,
    create_weekly_inspection_report: true,
    use_ai_report_generate: true,
    download_reports: true,
    manage_public_site_link: true,
  },
  inspector: {
    manage_admin_users: false,
    create_admin_users: false,
    deactivate_admin_users: false,
    assign_admin_permissions: false,
    manage_job_site_team: false,
    manage_users: false,
    view_security_logs: false,
    manage_cameras: false,
    manage_reports: true,
    manage_job_sites: false,
    create_job_sites: false,
    approve_pending_job_sites: false,
    view_pending_job_sites: false,
    assign_inspectors: false,
    initiate_inspections: true,
    review_assigned_inspections: true,
    publish_public_reports: false,
    assign_camera_to_job_site: false,
    assign_job_site_to_user: false,
    view_assigned_job_sites: true,
    view_cameras: true,
    view_reports: true,
    manage_own_account: true,
    create_weekly_inspection_report: true,
    use_ai_report_generate: true,
    download_reports: true,
    manage_public_site_link: false,
  },
  general_contractor: {
    manage_admin_users: false,
    create_admin_users: false,
    deactivate_admin_users: false,
    assign_admin_permissions: false,
    manage_job_site_team: false,
    manage_users: false,
    view_security_logs: false,
    manage_cameras: false,
    manage_reports: false,
    manage_job_sites: false,
    create_job_sites: true,
    approve_pending_job_sites: false,
    view_pending_job_sites: false,
    assign_inspectors: false,
    initiate_inspections: false,
    review_assigned_inspections: false,
    publish_public_reports: false,
    assign_camera_to_job_site: false,
    assign_job_site_to_user: false,
    view_assigned_job_sites: true,
    view_cameras: true,
    view_reports: true,
    manage_own_account: true,
    create_weekly_inspection_report: false,
    use_ai_report_generate: false,
    download_reports: true,
    manage_public_site_link: false,
  },
}

// Lightweight helper to keep permission checks consistent in components.
export function hasPermission(
  role: UserRole,
  permission: PermissionKey
): boolean {
  return ROLE_PERMISSIONS[role][permission]
}
