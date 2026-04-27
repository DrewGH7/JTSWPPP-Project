import { NextRequest } from 'next/server';

import {
  getAuthenticatedActor,
  requireActorPermission,
  requireActorSiteAccess,
} from '@/lib/auth/resource-access';
import { forbidden, notFound, ok, serverError } from '@/lib/api';
import { isManagerRole } from '@/lib/jobsite-workflow';
import { query, queryOne } from '@/lib/db';
import { requireAuth, type RouteContext } from '@/lib/require-auth';
import type { Site, UpdateSite } from '@/lib/types';

const MANAGER_EDITABLE_FIELDS: (keyof UpdateSite)[] = [
  'name',
  'location',
  'lifecycle_status',
  'status',
  'compliance_score',
  'thumbnail',
  'noi_days_remaining',
  'noi_total_days',
  'project_manager',
  'phone',
  'start_date',
  'estimated_completion',
  'last_inspection',
  'camera_uuids',
  'site_contact_name',
  'site_contact_phone',
  'site_contact_email',
  'metadata',
];

const CONTRACTOR_EDITABLE_FIELDS: (keyof UpdateSite)[] = [
  'name',
  'location',
  'thumbnail',
  'project_manager',
  'phone',
  'start_date',
  'estimated_completion',
  'site_contact_name',
  'site_contact_phone',
  'site_contact_email',
  'metadata',
];

export const GET = requireAuth(async (session, _req: NextRequest, { params }: RouteContext) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'view_assigned_job_sites');
    if (permissionError) {
      return permissionError;
    }

    const { id } = await params;
    const row = await queryOne<Site>('SELECT * FROM sites WHERE id = $1', [id]);
    if (!row) return notFound('Site not found');

    if (actor?.role === 'admin' && actor.companyId !== row.company_id) {
      return forbidden('Forbidden');
    }

    const accessError = requireActorSiteAccess(actor, row.id);
    if (accessError) {
      return accessError;
    }

    return ok(row);
  } catch (err) {
    return serverError(err);
  }
});

export const PUT = requireAuth(async (session, req: NextRequest, { params }: RouteContext) => {
  try {
    const actor = await getAuthenticatedActor(session);
    if (!actor) {
      return forbidden('Forbidden');
    }

    const canManageSites = isManagerRole(actor.role);
    const canEditAssignedSite = actor.role === 'general_contractor';

    if (!canManageSites && !canEditAssignedSite) {
      return forbidden('Forbidden');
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

    if (!canManageSites && existingSite.lifecycle_status === 'archived') {
      return forbidden('Archived jobsites can only be updated by admins.');
    }

    const body: UpdateSite = await req.json();

    const fields: string[] = [];
    const values: unknown[] = [];
    let idx = 1;
    const allowedFields = canManageSites
      ? MANAGER_EDITABLE_FIELDS
      : CONTRACTOR_EDITABLE_FIELDS;

    for (const key of allowedFields) {
      if (body[key] !== undefined) {
        fields.push(`${key} = $${idx++}`);
        values.push(body[key]);
      }
    }

    if (!fields.length) {
      return ok(existingSite);
    }

    if (!canManageSites) {
      // Contractor edits stay live but notify admin review instead of bouncing the jobsite back to pending.
      fields.push(`needs_review = TRUE`);
      fields.push(`review_requested_at = now()`);
    }

    fields.push(`updated_at = now()`);
    values.push(id);

    const row = await queryOne<Site>(
      `UPDATE sites SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`,
      values,
    );

    if (!row) return notFound('Site not found');
    return ok(row);
  } catch (err) {
    return serverError(err);
  }
});

export const DELETE = requireAuth(async (session, _req: NextRequest, { params }: RouteContext) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'manage_job_sites');
    if (permissionError) {
      return permissionError;
    }

    const { id } = await params;
    const existingSite = await queryOne<Site>('SELECT * FROM sites WHERE id = $1', [id]);
    if (!existingSite) return notFound('Site not found');

    if (actor?.role === 'admin' && actor.companyId !== existingSite.company_id) {
      return forbidden('Forbidden');
    }

    const accessError = requireActorSiteAccess(actor, existingSite.id);
    if (accessError) {
      return accessError;
    }

    const rows = await query<Site>('DELETE FROM sites WHERE id = $1 RETURNING id', [id]);
    if (!rows.length) return notFound('Site not found');
    return ok({ deleted: true, id });
  } catch (err) {
    return serverError(err);
  }
});
