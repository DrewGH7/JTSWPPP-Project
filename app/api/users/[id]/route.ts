import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';

import { ok, notFound, serverError, badRequest, forbidden } from '@/lib/api';
import { clearAuthCookies } from '@/lib/auth';
import { canManageTargetRole } from '@/lib/auth/access';
import { mapBackendPrivilegeToRole } from '@/lib/auth/backend-session';
import {
  revokeAllAuthSessionsForUser,
  withAuthSessionTransaction,
} from '@/lib/auth/session-store';
import { query, queryOne } from '@/lib/db';
import { requireAuth, type RouteContext } from '@/lib/require-auth';
import { isUuid, normalizeUuidInput } from '@/lib/validation/uuid';
import type { User, UpdateUser } from '@/lib/types';
import type { UserAccountStatus, UserRole } from '@/types';

const SAFE_COLUMNS = `
  uuid,
  first_name,
  last_name,
  privilege,
  created_at,
  company_id,
  sites_assigned,
  email,
  account_status,
  disabled_at
`;

// Includes the password hash so self-service password changes can verify current-password proof.
const LOOKUP_COLUMNS = `
  ${SAFE_COLUMNS},
  pass
`;

interface ManagedUserRow extends User {
  disabled_at: string | null;
  pass: string;
}

function parseUserRole(privilege: string): UserRole | null {
  try {
    return mapBackendPrivilegeToRole(privilege);
  } catch {
    return null;
  }
}

function isManagerRole(role: UserRole): boolean {
  return role === 'admin' || role === 'super_admin';
}

function isValidAccountStatus(value: unknown): value is UserAccountStatus {
  return value === 'pending' || value === 'active' || value === 'disabled';
}

async function getActorCompanyId(userId: string): Promise<string | null> {
  const actorCompany = await queryOne<{ company_id: string | null }>(
    'SELECT company_id FROM "Users" WHERE uuid = $1',
    [userId],
  );

  return actorCompany?.company_id ?? null;
}

function buildRevocationReason({
  passwordChanged,
  privilegeChanged,
  disabled,
}: {
  passwordChanged: boolean;
  privilegeChanged: boolean;
  disabled: boolean;
}): string | null {
  if (disabled) {
    return 'account disabled';
  }

  if (passwordChanged && privilegeChanged) {
    return 'password and privilege changed';
  }

  if (passwordChanged) {
    return 'password changed';
  }

  if (privilegeChanged) {
    return 'privilege changed';
  }

  return null;
}

function clearAuthCookiesOnResponse(response: NextResponse): NextResponse {
  // When the acting user revokes their own session via password change, the browser must drop stale cookies immediately.
  for (const cookie of clearAuthCookies()) {
    response.cookies.set({ ...cookie, httpOnly: true, path: cookie.path });
  }

  return response;
}

export const GET = requireAuth(async (session, _req: NextRequest, { params }: RouteContext) => {
  try {
    const { id } = await params;
    const row = await queryOne<User>(
      `SELECT ${SAFE_COLUMNS} FROM "Users" WHERE uuid = $1`,
      [id],
    );

    if (!row) {
      return notFound('User not found');
    }

    if (session.userId !== id) {
      const actorRole = parseUserRole(session.privilege);
      const targetRole = parseUserRole(row.privilege);

      if (!actorRole || !targetRole || !isManagerRole(actorRole)) {
        return forbidden('Forbidden');
      }

      if (!canManageTargetRole(actorRole, targetRole)) {
        return forbidden('Forbidden');
      }

      if (actorRole === 'admin') {
        const actorCompanyId = await getActorCompanyId(session.userId);
        if (!actorCompanyId || row.company_id !== actorCompanyId) {
          return forbidden('Forbidden');
        }
      }
    }

    return ok(row);
  } catch (err) {
    return serverError(err);
  }
});

export const PUT = requireAuth(async (session, req: NextRequest, { params }: RouteContext) => {
  try {
    const { id } = await params;
    const body: UpdateUser = await req.json();

    const actorRole = parseUserRole(session.privilege);
    if (!actorRole) {
      return forbidden('Forbidden');
    }

    const isSelfUpdate = session.userId === id;

    const targetUser = await queryOne<ManagedUserRow>(
      `SELECT ${LOOKUP_COLUMNS} FROM "Users" WHERE uuid = $1`,
      [id],
    );

    if (!targetUser) {
      return notFound('User not found');
    }

    const targetRole = parseUserRole(targetUser.privilege);
    if (!targetRole) {
      return serverError(new Error(`Unsupported target privilege "${targetUser.privilege}"`));
    }

    if (!isSelfUpdate && !isManagerRole(actorRole)) {
      return forbidden('Forbidden');
    }

    if (!isSelfUpdate && !canManageTargetRole(actorRole, targetRole)) {
      return forbidden('Forbidden');
    }

    if (!isSelfUpdate && actorRole === 'admin') {
      const actorCompanyId = await getActorCompanyId(session.userId);
      if (!actorCompanyId || targetUser.company_id !== actorCompanyId) {
        return forbidden('Forbidden');
      }
    }

    if (
      isSelfUpdate &&
      (body.privilege !== undefined ||
        body.company_id !== undefined ||
        body.sites_assigned !== undefined ||
        body.account_status !== undefined ||
        body.disabled !== undefined)
    ) {
      // Self-service edits are intentionally limited to profile fields and password changes. Role, assignment,
      // and account-lifecycle changes must stay in an admin-controlled workflow so users cannot escalate scope.
      return forbidden('You cannot change your own role, company, assignments, or account status.');
    }

    const nextRole =
      body.privilege !== undefined ? parseUserRole(body.privilege) : null;
    const requestedCompanyId =
      body.company_id !== undefined ? normalizeUuidInput(body.company_id) : undefined;

    if (body.privilege !== undefined && !nextRole) {
      return badRequest('privilege is invalid');
    }

    if (body.company_id !== undefined) {
      if (actorRole !== 'super_admin') {
        return forbidden('Only super admins can change company assignments.');
      }

      if (!requestedCompanyId) {
        return badRequest('company_id is required');
      }

      if (!isUuid(requestedCompanyId)) {
        return badRequest('company_id must be a valid UUID');
      }

      const company = await queryOne<{ id: string }>(
        'SELECT id FROM companies WHERE id = $1',
        [requestedCompanyId],
      );

      if (!company) {
        return badRequest('company_id does not reference an existing company.');
      }
    }

    if (body.account_status !== undefined && !isValidAccountStatus(body.account_status)) {
      return badRequest('account_status is invalid');
    }

    if (
      !isSelfUpdate &&
      nextRole &&
      !canManageTargetRole(actorRole, nextRole)
    ) {
      return forbidden('Forbidden');
    }

    if (
      body.company_id !== undefined &&
      requestedCompanyId !== undefined &&
      requestedCompanyId !== targetUser.company_id &&
      body.sites_assigned !== undefined
    ) {
      return badRequest(
        'Update company assignment separately from jobsite assignments.',
      );
    }

    const fields: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    if (body.first_name?.trim()) {
      fields.push(`first_name = $${idx++}`);
      values.push(body.first_name.trim());
    }

    if (body.last_name?.trim()) {
      fields.push(`last_name = $${idx++}`);
      values.push(body.last_name.trim());
    }

    if (body.email?.trim()) {
      fields.push(`email = $${idx++}`);
      values.push(body.email.trim().toLowerCase());
    }

    if (nextRole) {
      // Persist the canonical role key so backend and frontend authorization stay aligned.
      fields.push(`privilege = $${idx++}`);
      values.push(nextRole);
    }

    if (
      requestedCompanyId !== undefined &&
      requestedCompanyId !== targetUser.company_id
    ) {
      // Company reassignment changes the actor's tenancy scope, so existing site assignments are cleared and must be
      // re-established intentionally under the new company.
      fields.push(`company_id = $${idx++}`);
      values.push(requestedCompanyId);
      fields.push(`sites_assigned = ARRAY[]::uuid[]`);
    }

    if (body.sites_assigned !== undefined) {
      fields.push(`sites_assigned = $${idx++}`);
      values.push(body.sites_assigned);
    }

    const requestedAccountStatus = body.account_status;
    const previousAccountStatus = targetUser.account_status ?? (targetUser.disabled_at ? 'disabled' : 'active');
    const nextDisabledValue =
      requestedAccountStatus === 'disabled'
        ? new Date().toISOString()
        : requestedAccountStatus === 'active' || requestedAccountStatus === 'pending'
          ? null
          : body.disabled === true
            ? new Date().toISOString()
            : body.disabled === false
              ? null
              : undefined;

    if (requestedAccountStatus !== undefined) {
      fields.push(`account_status = $${idx++}`);
      values.push(requestedAccountStatus);
    }

    if (nextDisabledValue !== undefined) {
      // Disabling a user is modeled as a timestamp so support/audit flows can see when the account was cut off.
      fields.push(`disabled_at = $${idx++}`);
      values.push(nextDisabledValue);
    }

    const passwordChanged = Boolean(body.pass);
    if (body.pass) {
      if (isSelfUpdate) {
        // Session possession alone should not be enough to rotate a user's password; require current-password proof.
        if (!body.current_password?.trim()) {
          return badRequest('current_password is required to change your password.');
        }

        const currentPasswordMatches = await bcrypt.compare(
          body.current_password,
          targetUser.pass,
        );

        if (!currentPasswordMatches) {
          return forbidden('Current password is incorrect.');
        }
      }

      const hashed = await bcrypt.hash(body.pass, 12);
      fields.push(`pass = $${idx++}`);
      values.push(hashed);
    }

    if (!fields.length) {
      return ok(targetUser);
    }

    const privilegeChanged = nextRole !== null && nextRole !== targetRole;
    const wasDisabled = previousAccountStatus === 'disabled' || Boolean(targetUser.disabled_at);
    const disabled =
      (requestedAccountStatus === 'disabled' && previousAccountStatus !== 'disabled') ||
      (body.disabled === true && !wasDisabled);
    const revocationReason = buildRevocationReason({
      passwordChanged,
      privilegeChanged,
      disabled,
    });

    let updatedUser: ManagedUserRow | null = null;

    await withAuthSessionTransaction(async (client) => {
      // User changes and session revocation must commit together so auth state never lags account state.
      // The active Users schema does not expose an updated_at column, so only the requested fields are persisted here.
      const updateResult = await client.query<ManagedUserRow>(
        `UPDATE "Users"
         SET ${fields.join(', ')}
         WHERE uuid = $${idx}
         RETURNING ${SAFE_COLUMNS}`,
        [...values, id],
      );

      updatedUser = updateResult.rows[0] ?? null;

      if (!updatedUser || !revocationReason) {
        return;
      }

      // Sensitive account changes must invalidate live sessions in the same transaction so no request can observe
      // the new account state while still carrying an old, still-active session.
      await revokeAllAuthSessionsForUser(updatedUser.uuid, revocationReason, client);
    });

    if (!updatedUser) {
      return notFound('User not found');
    }

    const response = ok(updatedUser);

    if (revocationReason && isSelfUpdate) {
      // The acting browser still holds the revoked cookies until the response arrives, so clear them explicitly
      // when a user changes their own password and thereby revokes their own active sessions.
      return clearAuthCookiesOnResponse(response);
    }

    return response;
  } catch (err) {
    return serverError(err);
  }
});

export const DELETE = requireAuth(async (session, _req: NextRequest, { params }: RouteContext) => {
  try {
    const { id } = await params;

    const actorRole = parseUserRole(session.privilege);
    if (!actorRole || !isManagerRole(actorRole)) {
      return forbidden('Forbidden');
    }

    if (session.userId === id) {
      return forbidden('You cannot delete your own account.');
    }

    const targetUser = await queryOne<ManagedUserRow>(
      `SELECT ${SAFE_COLUMNS} FROM "Users" WHERE uuid = $1`,
      [id],
    );

    if (!targetUser) {
      return notFound('User not found');
    }

    const targetRole = parseUserRole(targetUser.privilege);
    if (!targetRole) {
      return serverError(new Error(`Unsupported target privilege "${targetUser.privilege}"`));
    }

    if (!canManageTargetRole(actorRole, targetRole)) {
      return forbidden('Forbidden');
    }

    if (actorRole === 'admin') {
      const actorCompanyId = await getActorCompanyId(session.userId);
      if (!actorCompanyId || targetUser.company_id !== actorCompanyId) {
        return forbidden('Forbidden');
      }
    }

    const rows = await query<User>('DELETE FROM "Users" WHERE uuid = $1 RETURNING uuid', [id]);
    if (!rows.length) return notFound('User not found');
    return ok({ deleted: true, id });
  } catch (err) {
    return serverError(err);
  }
});
