import { NextRequest } from 'next/server';
import { randomUUID } from 'crypto';
import bcrypt from 'bcryptjs';

import { canManageTargetRole } from '@/lib/auth/access';
import { mapBackendPrivilegeToRole } from '@/lib/auth/backend-session';
import { getAuthenticatedActor } from '@/lib/auth/resource-access';
import { badRequest, created, forbidden, ok, serverError } from '@/lib/api';
import { query } from '@/lib/db';
import { requireAuth } from '@/lib/require-auth';
import { isUuid, normalizeUuidInput } from '@/lib/validation/uuid';
import type { CreateUser, SessionPayload, User } from '@/lib/types';
import type { UserAccountStatus, UserRole } from '@/types';

function parseUserRole(privilege: string): UserRole | null {
  try {
    return mapBackendPrivilegeToRole(privilege);
  } catch {
    return null;
  }
}

// User-directory and account-creation routes are part of the admin management surface.
function isManagerRole(role: UserRole): boolean {
  return role === 'admin' || role === 'super_admin';
}

function isValidAccountStatus(value: unknown): value is UserAccountStatus {
  return value === 'pending' || value === 'active' || value === 'disabled';
}

// GET /api/users
export const GET = requireAuth(async (session: SessionPayload) => {
  try {
    const actor = await getAuthenticatedActor(session);
    if (!actor || !isManagerRole(actor.role)) {
      return forbidden('Forbidden');
    }

    const values: unknown[] = [];
    const where =
      actor.role === 'admin'
        ? (() => {
            if (!actor.companyId) {
              throw new Error('admin_company_scope_missing');
            }

            values.push(actor.companyId);
            return 'WHERE company_id = $1';
          })()
        : '';

    // Never return the password hash on list endpoints.
    const rows = await query<User>(
      `SELECT uuid, first_name, last_name, privilege, created_at,
              company_id, sites_assigned, email, account_status, disabled_at
       FROM "Users" ${where} ORDER BY last_name, first_name`,
      values,
    );
    return ok(rows);
  } catch (err) {
    if (err instanceof Error && err.message === 'admin_company_scope_missing') {
      return badRequest(
        'Admin accounts must be linked to a company before accessing the user directory.',
      );
    }

    return serverError(err);
  }
});

// POST /api/users
export const POST = requireAuth(async (session: SessionPayload, req: NextRequest) => {
  try {
    const actor = await getAuthenticatedActor(session);
    if (!actor || !isManagerRole(actor.role)) {
      return forbidden('Forbidden');
    }

    const body: CreateUser = await req.json();

    if (!body.first_name?.trim()) return badRequest('first_name is required');
    if (!body.last_name?.trim()) return badRequest('last_name is required');
    if (!body.email?.trim()) return badRequest('email is required');
    if (!body.pass) return badRequest('pass is required');
    if (!body.privilege?.trim()) return badRequest('privilege is required');
    if (body.account_status !== undefined && !isValidAccountStatus(body.account_status)) {
      return badRequest('account_status is invalid');
    }

    const targetRole = parseUserRole(body.privilege);
    if (!targetRole) {
      return badRequest('privilege is invalid');
    }

    // Preserve the existing role hierarchy by rejecting creations outside the actor's admin scope.
    if (!canManageTargetRole(actor.role, targetRole)) {
      return forbidden('Forbidden');
    }

    const requestedCompanyId = normalizeUuidInput(body.company_id);
    if (requestedCompanyId && !isUuid(requestedCompanyId)) {
      return badRequest('company_id must be a valid UUID');
    }

    let companyId: string | null;
    if (actor.role === 'super_admin') {
      companyId = requestedCompanyId;
    } else {
      if (!actor.companyId) {
        return badRequest(
          'Admin accounts must be linked to a company before creating users.',
        );
      }

      if (requestedCompanyId && requestedCompanyId !== actor.companyId) {
        return forbidden('Admins can only create users for their own company.');
      }

      companyId = actor.companyId;
    }

    if (!companyId) {
      return badRequest('company_id is required');
    }

    const hashed = await bcrypt.hash(body.pass, 12);
    const createdAt = new Date().toISOString();
    const userId = randomUUID();

    const rows = await query<User>(
      `INSERT INTO "Users" (
         uuid,
         first_name,
         last_name,
         privilege,
         created_at,
         email,
         pass,
         company_id,
         account_status,
         sites_assigned
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       RETURNING uuid, first_name, last_name, privilege, created_at, company_id, sites_assigned, email, account_status, disabled_at`,
      [
        userId,
        body.first_name.trim(),
        body.last_name.trim(),
        targetRole,
        createdAt,
        body.email.trim().toLowerCase(),
        hashed,
        companyId,
        body.account_status ?? 'active',
        body.sites_assigned ?? null,
      ],
    );

    return created(rows[0]);
  } catch (err) {
    return serverError(err);
  }
});
