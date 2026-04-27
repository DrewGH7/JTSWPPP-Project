import { describe, expect, it } from 'vitest';

import { canAccessDashboardPath, canAccessSite, getAccessibleSiteIds } from '@/lib/auth/access';
import { hasPermission } from '@/lib/auth/permissions';
import type { SessionUser, UserRole } from '@/types';

function buildSessionUser(role: UserRole, assignedSiteIds: string[] = ['site-1']): SessionUser {
  return {
    id: 'user-1',
    email: 'user@example.com',
    name: 'User',
    role,
    companyId: 'company-1',
    assignedSiteIds,
  };
}

describe('dashboard access helpers', () => {
  it('treats admins as unrestricted site viewers', () => {
    const admin = buildSessionUser('admin');

    expect(getAccessibleSiteIds(admin, ['site-1', 'site-2'])).toEqual(['site-1', 'site-2']);
    expect(canAccessSite(admin, 'site-2')).toBe(true);
  });

  it('allows general contractors to access new-project but not pending approvals', () => {
    expect(canAccessDashboardPath('general_contractor', '/dashboard/new-project')).toBe(true);
    expect(canAccessDashboardPath('general_contractor', '/dashboard/pending')).toBe(false);
    expect(hasPermission('general_contractor', 'create_job_sites')).toBe(true);
    expect(hasPermission('general_contractor', 'view_pending_job_sites')).toBe(false);
  });

  it('reserves admin account creation for super admins and report publishing for admin roles', () => {
    expect(hasPermission('super_admin', 'create_admin_users')).toBe(true);
    expect(hasPermission('admin', 'create_admin_users')).toBe(false);
    expect(hasPermission('admin', 'publish_public_reports')).toBe(true);
    expect(hasPermission('general_contractor', 'publish_public_reports')).toBe(false);
  });

  it('allows inspectors into inspect workflows but not pending jobsite approvals', () => {
    expect(canAccessDashboardPath('inspector', '/dashboard/inspect')).toBe(true);
    expect(canAccessDashboardPath('inspector', '/dashboard/pending')).toBe(false);
    expect(hasPermission('inspector', 'review_assigned_inspections')).toBe(true);
  });
});
