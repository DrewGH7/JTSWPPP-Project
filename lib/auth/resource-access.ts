import type { NextResponse } from 'next/server'

import { type SessionPayload } from '@/lib/auth'
import { mapBackendPrivilegeToRole } from '@/lib/auth/backend-session'
import { hasPermission, type PermissionKey } from '@/lib/auth/permissions'
import { forbidden } from '@/lib/api'
import { queryOne } from '@/lib/db'
import type { UserRole } from '@/types'

interface ActorRow {
  privilege: string
  company_id: string | null
  sites_assigned: string[] | null
}

export interface AuthenticatedActor {
  userId: string
  role: UserRole
  companyId: string | null
  assignedSiteIds: string[]
}

// The current backend model only gives global site visibility to super admins.
function hasUnrestrictedSiteAccess(role: UserRole): boolean {
  return role === 'super_admin' || role === 'admin'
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

// Reads the canonical actor role and assignment scope from the Users table so
// route authorization does not depend on stale client-side session mirrors.
export async function getAuthenticatedActor(
  session: SessionPayload,
): Promise<AuthenticatedActor | null> {
  const actorRow = await queryOne<ActorRow>(
    `SELECT privilege, company_id, sites_assigned FROM "Users" WHERE uuid = $1`,
    [session.userId],
  )

  if (!actorRow) {
    return null
  }

  return {
    userId: session.userId,
    role: mapBackendPrivilegeToRole(actorRow.privilege),
    companyId: actorRow.company_id,
    assignedSiteIds: normalizeAssignedSiteIds(actorRow.sites_assigned),
  }
}

export function requireActorPermission(
  actor: AuthenticatedActor | null,
  permission: PermissionKey,
): NextResponse | null {
  if (!actor || !hasPermission(actor.role, permission)) {
    return forbidden('Forbidden')
  }

  return null
}

export function canActorAccessSite(
  actor: AuthenticatedActor | null,
  siteId: string,
): boolean {
  if (!actor) {
    return false
  }

  if (hasUnrestrictedSiteAccess(actor.role)) {
    return true
  }

  return actor.assignedSiteIds.includes(siteId)
}

export function requireActorSiteAccess(
  actor: AuthenticatedActor | null,
  siteId: string,
): NextResponse | null {
  if (!canActorAccessSite(actor, siteId)) {
    return forbidden('Forbidden')
  }

  return null
}

// Shared SQL fragment builder keeps list endpoints aligned with the same
// assignment-based visibility rules as detail endpoints.
export function appendAccessibleSiteConstraint(
  actor: AuthenticatedActor | null,
  columnName: string,
  conditions: string[],
  values: unknown[],
  index: number,
): number {
  if (!actor) {
    conditions.push('1 = 0')
    return index
  }

  if (hasUnrestrictedSiteAccess(actor.role)) {
    return index
  }

  if (!actor.assignedSiteIds.length) {
    conditions.push('1 = 0')
    return index
  }

  conditions.push(`${columnName} = ANY($${index})`)
  values.push(actor.assignedSiteIds)
  return index + 1
}
