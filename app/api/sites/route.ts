import { NextRequest } from 'next/server';

import {
  appendAccessibleSiteConstraint,
  getAuthenticatedActor,
  requireActorPermission,
} from '@/lib/auth/resource-access';
import { badRequest, created, forbidden, ok, serverError } from '@/lib/api';
import {
  buildSitePublicSlug,
  getInitialJobsiteLifecycleStatus,
  isManagerRole,
} from '@/lib/jobsite-workflow';
import { query, withDbTransaction } from '@/lib/db';
import { requireAuth } from '@/lib/require-auth';
import { isUuid, normalizeUuidInput } from '@/lib/validation/uuid';
import type {
  CreateSite,
  JobsiteLifecycleStatus,
  SessionPayload,
  Site,
} from '@/lib/types';

const VALID_LIFECYCLE_STATUSES: JobsiteLifecycleStatus[] = [
  'pending',
  'active',
  'archived',
];

function parseLifecycleStatus(
  value: string | null | undefined,
): JobsiteLifecycleStatus | null {
  if (!value) {
    return null;
  }

  const normalized = value.trim().toLowerCase();
  if (
    normalized === 'pending' ||
    normalized === 'active' ||
    normalized === 'archived'
  ) {
    return normalized;
  }

  return null;
}

// GET /api/sites?company_id=...&lifecycle_status=...
export const GET = requireAuth(async (session: SessionPayload, req: NextRequest) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'view_assigned_job_sites');
    if (permissionError) {
      return permissionError;
    }

    if (!actor) {
      return forbidden('Forbidden');
    }

    const { searchParams } = new URL(req.url);
    const requestedCompanyId = normalizeUuidInput(searchParams.get('company_id'));
    const lifecycleStatus = parseLifecycleStatus(
      searchParams.get('lifecycle_status'),
    );

    if (searchParams.get('company_id') && requestedCompanyId && !isUuid(requestedCompanyId)) {
      return badRequest('company_id must be a valid UUID');
    }

    if (searchParams.get('lifecycle_status') && !lifecycleStatus) {
      return badRequest(
        `lifecycle_status must be one of ${VALID_LIFECYCLE_STATUSES.join(', ')}`,
      );
    }

    const conditions: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    let scopedCompanyId = requestedCompanyId;
    if (actor.role === 'admin') {
      if (!actor.companyId) {
        return badRequest(
          'Admin accounts must be linked to a company before viewing job sites.',
        );
      }

      if (scopedCompanyId && scopedCompanyId !== actor.companyId) {
        return forbidden('Admins can only view job sites for their own company.');
      }

      scopedCompanyId = actor.companyId;
    }

    if (scopedCompanyId) {
      conditions.push(`company_id = $${idx++}`);
      values.push(scopedCompanyId);
    }

    if (lifecycleStatus) {
      conditions.push(`lifecycle_status = $${idx++}`);
      values.push(lifecycleStatus);
    }

    idx = appendAccessibleSiteConstraint(actor, 'id', conditions, values, idx);

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await query<Site>(
      `SELECT * FROM sites ${where} ORDER BY name`,
      values,
    );

    return ok(rows);
  } catch (err) {
    return serverError(err);
  }
});

// POST /api/sites
export const POST = requireAuth(async (session: SessionPayload, req: NextRequest) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'create_job_sites');
    if (permissionError) {
      return permissionError;
    }

    if (!actor) {
      return forbidden('Forbidden');
    }

    const body: CreateSite = await req.json();

    const requestedCompanyId = normalizeUuidInput(body.company_id);
    if (requestedCompanyId && !isUuid(requestedCompanyId)) {
      return badRequest('company_id must be a valid UUID');
    }

    const companyId =
      actor.role === 'general_contractor'
        ? actor.companyId ?? requestedCompanyId ?? null
        : actor.role === 'admin'
          ? actor.companyId
          : requestedCompanyId ?? actor.companyId ?? null;
    const name = body.name?.trim();
    const location = body.location?.trim() || null;

    if (actor.role === 'admin') {
      if (!actor.companyId) {
        return badRequest(
          'Admin accounts must be linked to a company before creating job sites.',
        );
      }

      if (requestedCompanyId && requestedCompanyId !== actor.companyId) {
        return forbidden('Admins can only create job sites for their own company.');
      }
    }

    if (!companyId) {
      return badRequest('company_id is required');
    }
    if (!isUuid(companyId)) {
      return badRequest('company_id must be a valid UUID');
    }
    if (!name) return badRequest('name is required');

    const requestedLifecycleStatus = parseLifecycleStatus(body.lifecycle_status ?? null);
    if (body.lifecycle_status && !requestedLifecycleStatus) {
      return badRequest(
        `lifecycle_status must be one of ${VALID_LIFECYCLE_STATUSES.join(', ')}`,
      );
    }

    const lifecycleStatus =
      actor.role === 'general_contractor'
        ? 'pending'
        : requestedLifecycleStatus ?? getInitialJobsiteLifecycleStatus(actor.role);

    const approvedAt =
      lifecycleStatus === 'active' && isManagerRole(actor.role)
        ? new Date().toISOString()
        : null;
    const siteStatus =
      body.status ?? 'pending';
    const publicSlug = buildSitePublicSlug(name);
    const metadata =
      body.metadata && typeof body.metadata === 'object' ? body.metadata : {};

    let createdSite: Site | null = null;

    await withDbTransaction(async (client) => {
      const insertResult = await client.query<Site>(
        `INSERT INTO sites (
           company_id,
           name,
           location,
           status,
           lifecycle_status,
           compliance_score,
           thumbnail,
           noi_days_remaining,
           noi_total_days,
           project_manager,
           phone,
           start_date,
           estimated_completion,
           last_inspection,
           camera_uuids,
           site_contact_name,
           site_contact_phone,
           site_contact_email,
           public_slug,
           approved_at,
           approved_by_user_id,
           created_by_user_id,
           needs_review,
           review_requested_at,
           metadata
         ) VALUES (
           $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,
           $11,$12,$13,$14,$15,$16,$17,$18,$19,$20,
           $21,$22,$23,$24,$25
         )
         RETURNING *`,
        [
          companyId,
          name,
          location,
          siteStatus,
          lifecycleStatus,
          body.compliance_score ?? 0,
          body.thumbnail ?? null,
          body.noi_days_remaining ?? null,
          body.noi_total_days ?? null,
          body.project_manager ?? null,
          body.phone ?? null,
          body.start_date ?? null,
          body.estimated_completion ?? null,
          body.last_inspection ?? null,
          body.camera_uuids ?? null,
          body.site_contact_name ?? null,
          body.site_contact_phone ?? null,
          body.site_contact_email ?? null,
          publicSlug,
          approvedAt,
          approvedAt ? actor.userId : null,
          actor.userId,
          false,
          null,
          metadata,
        ],
      );

      createdSite = insertResult.rows[0] ?? null;

      if (!createdSite) {
        throw new Error('Insert returned no row');
      }

      if (actor.role === 'general_contractor') {
        await client.query(
          `UPDATE "Users"
           SET sites_assigned = ARRAY(
             SELECT DISTINCT unnest(
               COALESCE(sites_assigned, ARRAY[]::uuid[]) || $1::uuid
             )
           )
           WHERE uuid = $2`,
          [createdSite.id, actor.userId],
        );
      }
    });

    if (!createdSite) {
      return serverError(new Error('Insert returned no row'));
    }

    return created(createdSite);
  } catch (err) {
    return serverError(err);
  }
});
