import type { SessionUser, UserRole } from '@/types';

// Adapter layer between backend auth payloads and frontend session contracts.
// Keep all role/name/assignment normalization in one place to avoid drift.
export interface BackendAuthUser {
  uuid: string;
  email: string;
  first_name: string;
  last_name: string;
  privilege: string;
  company_id?: string | null;
  company_name?: string | null;
  company_contact_phone?: string | null;
  company_review_status?: 'pending_review' | 'active' | 'archived' | null;
  sites_assigned?: string[] | null;
}

// Normalizes privilege strings so backend casing/spacing differences do not break role mapping.
function normalizePrivilege(value: string): string {
  return value.trim().toLowerCase().replace(/[\s-]+/g, '_');
}

// Converts backend privilege values into the frontend's canonical role union.
export function mapBackendPrivilegeToRole(privilege: string): UserRole {
  const normalized = normalizePrivilege(privilege);

  if (normalized === 'super_admin' || normalized === 'superadmin') {
    return 'super_admin';
  }
  // BACKEND-INTEGRATION compatibility:
  // `manager` and `viewer` remain mapped for legacy/transition payloads.
  if (normalized === 'admin' || normalized === 'manager') {
    return 'admin';
  }
  if (normalized === 'inspector') {
    return 'inspector';
  }
  if (
    normalized === 'general_contractor' ||
    normalized === 'generalcontractor' ||
    normalized === 'viewer'
  ) {
    return 'general_contractor';
  }

  throw new Error(`Unsupported backend privilege "${privilege}"`);
}

// Cleans assignment payloads before they reach UI guards and route filters.
function sanitizeAssignedSiteIds(
  siteIds: string[] | null | undefined,
): string[] {
  if (!siteIds || siteIds.length === 0) {
    return [];
  }

  // Trim + dedupe to keep client route filters stable even with inconsistent DB values.
  return Array.from(
    new Set(
      siteIds
        .map((value) => value?.toString().trim())
        .filter((value): value is string => Boolean(value)),
    ),
  );
}

// Builds the frontend session user shape from the backend auth payload returned by `/api/auth/me`.
export function toSessionUserFromBackend(
  backendUser: BackendAuthUser,
): SessionUser {
  const firstName = backendUser.first_name?.trim() ?? '';
  const lastName = backendUser.last_name?.trim() ?? '';
  const fullName = `${firstName} ${lastName}`.trim();

  return {
    id: backendUser.uuid,
    email: backendUser.email,
    name: fullName || backendUser.email,
    firstName,
    lastName,
    role: mapBackendPrivilegeToRole(backendUser.privilege),
    // Preserve missing company scope as undefined so manager workflows can require
    // an explicit company choice instead of leaking a fake placeholder UUID.
    companyId: backendUser.company_id?.trim() || undefined,
    companyName: backendUser.company_name?.trim() || undefined,
    companyPhone: backendUser.company_contact_phone?.trim() || undefined,
    companyReviewStatus: backendUser.company_review_status ?? undefined,
    assignedSiteIds: sanitizeAssignedSiteIds(backendUser.sites_assigned),
  };
}
