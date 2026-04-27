import { NextRequest } from 'next/server';

import { canManageTargetRole } from '@/lib/auth/access';
import { mapBackendPrivilegeToRole } from '@/lib/auth/backend-session';
import {
  getAuthenticatedActor,
  requireActorPermission,
  requireActorSiteAccess,
} from '@/lib/auth/resource-access';
import { badRequest, forbidden, notFound, ok, serverError } from '@/lib/api';
import { query, queryOne, withDbTransaction } from '@/lib/db';
import { requireAuth, type RouteContext } from '@/lib/require-auth';
import { syncSiteCameraAssignments } from '@/lib/site-camera-sync';
import type { Site } from '@/lib/types';
import type { UserAccountStatus, UserRole } from '@/types';

interface ApprovalRequestBody {
  name?: string;
  location?: string | null;
  project_manager?: string | null;
  phone?: string | null;
  start_date?: string | null;
  estimated_completion?: string | null;
  site_contact_name?: string | null;
  site_contact_phone?: string | null;
  site_contact_email?: string | null;
  metadata?: Record<string, unknown>;
  assigned_user_ids?: string[];
  attach_camera_ids?: string[];
}

interface ApprovalUserRow {
  uuid: string;
  privilege: string;
  company_id: string | null;
  sites_assigned: string[] | null;
  account_status: UserAccountStatus | null;
  disabled_at: string | null;
}

interface ApprovalCameraRow {
  id: string;
  site_id: string;
}

interface SiteAssignmentRow {
  uuid: string;
}

interface SiteCameraIdRow {
  id: string;
}

function normalizeUuidArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return Array.from(
    new Set(
      value
        .map((entry) => entry?.toString().trim())
        .filter((entry): entry is string => Boolean(entry)),
    ),
  );
}

function normalizeOptionalText(value: unknown): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }

  const normalized = value?.toString().trim() ?? '';
  return normalized ? normalized : null;
}

function mergeMetadata(
  currentValue: Site['metadata'],
  nextValue: ApprovalRequestBody['metadata'],
): Record<string, unknown> | undefined {
  if (nextValue === undefined) {
    return currentValue ?? undefined;
  }

  return {
    ...(currentValue ?? {}),
    ...nextValue,
  };
}

function parseApprovalPayload(rawBody: string): ApprovalRequestBody {
  if (!rawBody.trim()) {
    return {};
  }

  const parsed = JSON.parse(rawBody);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Approval payload must be a JSON object.');
  }

  return parsed as ApprovalRequestBody;
}

function parseUserRole(privilege: string): UserRole | null {
  try {
    return mapBackendPrivilegeToRole(privilege);
  } catch {
    return null;
  }
}

function isDisabledAccount(user: ApprovalUserRow): boolean {
  return user.account_status === 'disabled' || Boolean(user.disabled_at);
}

function normalizeAssignedSiteIds(siteIds: string[] | null | undefined): string[] {
  if (!siteIds?.length) {
    return [];
  }

  return Array.from(
    new Set(
      siteIds
        .map((siteId) => siteId?.toString().trim())
        .filter((siteId): siteId is string => Boolean(siteId)),
    ),
  );
}

// POST /api/sites/[id]/approve
export const POST = requireAuth(async (session, req: NextRequest, { params }: RouteContext) => {
  try {
    const actor = await getAuthenticatedActor(session);
    if (!actor) {
      return forbidden('Forbidden');
    }

    const permissionError = requireActorPermission(actor, 'approve_pending_job_sites');
    if (permissionError) {
      return permissionError;
    }

    const { id } = await params;
    const existingSite = await queryOne<Site>('SELECT * FROM sites WHERE id = $1', [id]);
    if (!existingSite) return notFound('Site not found');

    if (actor.role === 'admin' && actor.companyId !== existingSite.company_id) {
      return forbidden('Forbidden');
    }

    const accessError = requireActorSiteAccess(actor, existingSite.id);
    if (accessError) {
      return accessError;
    }

    if (existingSite.lifecycle_status === 'archived') {
      return badRequest('Archived jobsites cannot be approved.');
    }

    const body = parseApprovalPayload(await req.text());

    if (body.metadata !== undefined && (!body.metadata || typeof body.metadata !== 'object' || Array.isArray(body.metadata))) {
      return badRequest('metadata must be a JSON object.');
    }

    const nextAssignedUserIds =
      body.assigned_user_ids !== undefined ? normalizeUuidArray(body.assigned_user_ids) : null;
    const attachCameraIds =
      body.attach_camera_ids !== undefined ? normalizeUuidArray(body.attach_camera_ids) : null;

    const [currentlyAssignedUsers, currentSiteCameras] = await Promise.all([
      query<SiteAssignmentRow>(
        `SELECT uuid
         FROM "Users"
         WHERE $1::uuid = ANY(COALESCE(sites_assigned, ARRAY[]::uuid[]))`,
        [id],
      ),
      query<SiteCameraIdRow>('SELECT id FROM cameras WHERE site_id = $1', [id]),
    ]);

    const currentAssignedUserIds = currentlyAssignedUsers.map((user) => user.uuid);
    const currentSiteCameraIds = currentSiteCameras.map((camera) => camera.id);
    const finalAssignedUserIds = nextAssignedUserIds ?? currentAssignedUserIds;
    const finalCameraIds = Array.from(
      new Set([...(attachCameraIds ?? []), ...currentSiteCameraIds]),
    );

    const nextName = normalizeOptionalText(body.name) ?? existingSite.name;
    const nextLocation = normalizeOptionalText(body.location) ?? existingSite.location ?? null;
    const nextProjectManager =
      normalizeOptionalText(body.project_manager) ?? existingSite.project_manager ?? null;
    const nextSiteContactName =
      normalizeOptionalText(body.site_contact_name) ?? existingSite.site_contact_name ?? null;

    if (existingSite.lifecycle_status === 'pending') {
      if (!nextName) {
        return badRequest('name is required before activation.');
      }

      if (!nextLocation) {
        return badRequest('location is required before activation.');
      }

      if (!nextProjectManager && !nextSiteContactName) {
        return badRequest('Provide a project manager or site contact before activation.');
      }

      if (!finalAssignedUserIds.length) {
        return badRequest('Assign at least one user before activation.');
      }

      if (!finalCameraIds.length) {
        return badRequest('Assign at least one camera before activation.');
      }
    }

    let selectedUsers: ApprovalUserRow[] = [];
    if (nextAssignedUserIds !== null) {
      if (nextAssignedUserIds.length) {
        selectedUsers = await query<ApprovalUserRow>(
          `SELECT uuid, privilege, company_id, sites_assigned, account_status, disabled_at
           FROM "Users"
           WHERE uuid = ANY($1::uuid[])`,
          [nextAssignedUserIds],
        );
      }

      if (selectedUsers.length !== nextAssignedUserIds.length) {
        return badRequest('One or more selected users were not found.');
      }

      for (const selectedUser of selectedUsers) {
        if (existingSite.company_id && selectedUser.company_id !== existingSite.company_id) {
          return badRequest('Assigned users must belong to the same company as the jobsite.');
        }

        const targetRole = parseUserRole(selectedUser.privilege);
        if (!targetRole || !canManageTargetRole(actor.role, targetRole)) {
          return badRequest('One or more selected users are outside your management scope.');
        }

        if (isDisabledAccount(selectedUser)) {
          return badRequest('Disabled users cannot be assigned to an activated jobsite.');
        }
      }
    }

    let selectedCameras: ApprovalCameraRow[] = [];
    if (attachCameraIds !== null) {
      if (attachCameraIds.length) {
        selectedCameras = await query<ApprovalCameraRow>(
          'SELECT id, site_id FROM cameras WHERE id = ANY($1::uuid[])',
          [attachCameraIds],
        );
      }

      if (selectedCameras.length !== attachCameraIds.length) {
        return badRequest('One or more selected cameras were not found.');
      }

      for (const camera of selectedCameras) {
        const cameraAccessError = requireActorSiteAccess(actor, camera.site_id);
        if (cameraAccessError) {
          return badRequest('One or more selected cameras are outside your accessible jobsites.');
        }
      }
    }

    const row = await withDbTransaction(async (client) => {
      const siteFields: string[] = [];
      const siteValues: unknown[] = [];
      let siteIndex = 1;

      const setSiteField = (column: string, value: unknown) => {
        siteFields.push(`${column} = $${siteIndex++}`);
        siteValues.push(value);
      };

      const normalizedName = normalizeOptionalText(body.name);
      const normalizedLocation = normalizeOptionalText(body.location);
      const normalizedProjectManager = normalizeOptionalText(body.project_manager);
      const normalizedPhone = normalizeOptionalText(body.phone);
      const normalizedStartDate = normalizeOptionalText(body.start_date);
      const normalizedEstimatedCompletion = normalizeOptionalText(body.estimated_completion);
      const normalizedContactName = normalizeOptionalText(body.site_contact_name);
      const normalizedContactPhone = normalizeOptionalText(body.site_contact_phone);
      const normalizedContactEmail = normalizeOptionalText(body.site_contact_email);

      if (normalizedName !== undefined) {
        setSiteField('name', normalizedName);
      }
      if (normalizedLocation !== undefined) {
        setSiteField('location', normalizedLocation);
      }
      if (normalizedProjectManager !== undefined) {
        setSiteField('project_manager', normalizedProjectManager);
      }
      if (normalizedPhone !== undefined) {
        setSiteField('phone', normalizedPhone);
      }
      if (normalizedStartDate !== undefined) {
        setSiteField('start_date', normalizedStartDate);
      }
      if (normalizedEstimatedCompletion !== undefined) {
        setSiteField('estimated_completion', normalizedEstimatedCompletion);
      }
      if (normalizedContactName !== undefined) {
        setSiteField('site_contact_name', normalizedContactName);
      }
      if (normalizedContactPhone !== undefined) {
        setSiteField('site_contact_phone', normalizedContactPhone);
      }
      if (normalizedContactEmail !== undefined) {
        setSiteField('site_contact_email', normalizedContactEmail);
      }
      if (body.metadata !== undefined) {
        setSiteField('metadata', mergeMetadata(existingSite.metadata, body.metadata) ?? {});
      }

      if (existingSite.lifecycle_status === 'pending') {
        siteFields.push(`lifecycle_status = 'active'`);
      }
      siteFields.push(`status = CASE WHEN status = 'pending' THEN 'warning' ELSE status END`);
      siteFields.push(`approved_at = now()`);
      setSiteField('approved_by_user_id', session.userId);
      siteFields.push(`needs_review = FALSE`);
      siteFields.push(`review_requested_at = NULL`);
      siteFields.push(`updated_at = now()`);

      siteValues.push(id);
      const siteUpdateResult = await client.query<Site>(
        `UPDATE sites
         SET ${siteFields.join(', ')}
         WHERE id = $${siteIndex}
         RETURNING *`,
        siteValues,
      );

      const updatedSite = siteUpdateResult.rows[0] ?? null;
      if (!updatedSite) {
        return null;
      }

      if (nextAssignedUserIds !== null) {
        const manageableCompanyUsers = await client.query<ApprovalUserRow>(
          `SELECT uuid, privilege, company_id, sites_assigned, account_status, disabled_at
           FROM "Users"
           WHERE company_id IS NOT DISTINCT FROM $1`,
          [existingSite.company_id ?? null],
        );

        for (const companyUser of manageableCompanyUsers.rows) {
          const targetRole = parseUserRole(companyUser.privilege);
          if (!targetRole || !canManageTargetRole(actor.role, targetRole)) {
            continue;
          }

          const currentAssignments = normalizeAssignedSiteIds(companyUser.sites_assigned);
          const shouldBeAssigned = nextAssignedUserIds.includes(companyUser.uuid);
          const nextAssignments = shouldBeAssigned
            ? Array.from(new Set([...currentAssignments, id]))
            : currentAssignments.filter((siteId) => siteId !== id);

          if (JSON.stringify(nextAssignments) === JSON.stringify(currentAssignments)) {
            continue;
          }

          await client.query(
            `UPDATE "Users"
             SET sites_assigned = $1::uuid[]
             WHERE uuid = $2`,
            [nextAssignments, companyUser.uuid],
          );
        }
      }

      const sitesToSync = [id];
      if (attachCameraIds !== null && attachCameraIds.length) {
        await client.query(
          `UPDATE cameras
           SET site_id = $1, updated_at = now()
           WHERE id = ANY($2::uuid[])`,
          [id, attachCameraIds],
        );

        sitesToSync.push(...selectedCameras.map((camera) => camera.site_id));
      }

      await syncSiteCameraAssignments(client, sitesToSync);

      const refreshedSite = await client.query<Site>('SELECT * FROM sites WHERE id = $1', [id]);
      return refreshedSite.rows[0] ?? updatedSite;
    });

    if (!row) return notFound('Site not found');
    return ok(row);
  } catch (err) {
    if (err instanceof SyntaxError) {
      return badRequest('Approval payload must be valid JSON.');
    }

    if (err instanceof Error && err.message === 'Approval payload must be a JSON object.') {
      return badRequest(err.message);
    }

    return serverError(err);
  }
});
