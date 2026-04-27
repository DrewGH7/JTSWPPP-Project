import { NextRequest, NextResponse } from 'next/server';

import {
  appendAccessibleSiteConstraint,
  getAuthenticatedActor,
  requireActorPermission,
  requireActorSiteAccess,
} from '@/lib/auth/resource-access';
import { mapBackendPrivilegeToRole } from '@/lib/auth/backend-session';
import { badRequest, created, ok, serverError } from '@/lib/api';
import { query, queryOne } from '@/lib/db';
import { isManagerRole } from '@/lib/jobsite-workflow';
import { requireAuth } from '@/lib/require-auth';
import type {
  CreateReport,
  Report,
  ReportWorkflowStatus,
  SessionPayload,
} from '@/lib/types';

interface AssignableInspectorRow {
  uuid: string;
  privilege: string;
  sites_assigned: string[] | null;
  account_status?: string | null;
  disabled_at?: string | null;
}

const VALID_WORKFLOW_STATUSES: ReportWorkflowStatus[] = [
  'draft',
  'pending_review',
  'reviewed',
  'finalized',
  'cancelled',
];

function parseWorkflowStatus(
  value: string | null | undefined,
): ReportWorkflowStatus | null {
  if (!value) {
    return null;
  }

  const normalized = value.trim().toLowerCase();
  if (
    normalized === 'draft' ||
    normalized === 'pending_review' ||
    normalized === 'reviewed' ||
    normalized === 'finalized' ||
    normalized === 'cancelled'
  ) {
    return normalized;
  }

  return null;
}

function normalizeAssignedSiteIds(
  siteIds: string[] | null | undefined,
): string[] {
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

async function resolveAssignedInspectorUserId(
  actor: NonNullable<Awaited<ReturnType<typeof getAuthenticatedActor>>>,
  siteId: string,
  requestedInspectorUserId: string | undefined,
  workflowStatus: ReportWorkflowStatus,
): Promise<{ assignedInspectorUserId: string | null; error: NextResponse | null }> {
  const trimmedInspectorUserId = requestedInspectorUserId?.trim() || null;
  const managerInitiatedReview = workflowStatus === 'pending_review' && isManagerRole(actor.role);

  if (actor.role === 'inspector') {
    if (trimmedInspectorUserId && trimmedInspectorUserId !== actor.userId) {
      return {
        assignedInspectorUserId: null,
        error: badRequest('Inspectors can only assign inspection reports to themselves.'),
      };
    }

    return { assignedInspectorUserId: actor.userId, error: null };
  }

  if (!trimmedInspectorUserId) {
    if (managerInitiatedReview) {
      const assignedInspectors = await query<AssignableInspectorRow>(
        `SELECT uuid, privilege, sites_assigned, account_status, disabled_at
         FROM "Users"
         WHERE $1::uuid = ANY(COALESCE(sites_assigned, ARRAY[]::uuid[]))`,
        [siteId],
      );

      const activeInspectors = assignedInspectors.filter((inspectorRow) => {
        if (inspectorRow.disabled_at || inspectorRow.account_status === 'disabled') {
          return false;
        }

        return mapBackendPrivilegeToRole(inspectorRow.privilege) === 'inspector';
      });

      if (activeInspectors.length === 1) {
        return { assignedInspectorUserId: activeInspectors[0].uuid, error: null };
      }

      return {
        assignedInspectorUserId: null,
        error: badRequest(
          activeInspectors.length === 0
            ? 'Exactly one active assigned inspector is required before a manager can initiate an inspection report.'
            : 'Multiple active inspectors are assigned to this jobsite. Keep one assigned inspector before initiating an inspection report.',
        ),
      };
    }

    return { assignedInspectorUserId: null, error: null };
  }

  const inspectorRow = await queryOne<AssignableInspectorRow>(
    `SELECT uuid, privilege, sites_assigned, account_status, disabled_at
     FROM "Users"
     WHERE uuid = $1`,
    [trimmedInspectorUserId],
  );

  if (!inspectorRow || inspectorRow.disabled_at || inspectorRow.account_status === 'disabled') {
    return {
      assignedInspectorUserId: null,
      error: badRequest('assigned_inspector_user_id must reference an active inspector account.'),
    };
  }

  if (mapBackendPrivilegeToRole(inspectorRow.privilege) !== 'inspector') {
    return {
      assignedInspectorUserId: null,
      error: badRequest('assigned_inspector_user_id must reference an inspector account.'),
    };
  }

  if (!normalizeAssignedSiteIds(inspectorRow.sites_assigned).includes(siteId)) {
    return {
      assignedInspectorUserId: null,
      error: badRequest('Assigned inspector must already be assigned to this jobsite.'),
    };
  }

  return { assignedInspectorUserId: trimmedInspectorUserId, error: null };
}

// GET /api/reports?site_id=...&type=...&workflow_status=...&published=true|false
export const GET = requireAuth(async (session: SessionPayload, req: NextRequest) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'view_reports');
    if (permissionError) {
      return permissionError;
    }

    const { searchParams } = new URL(req.url);
    const siteId = searchParams.get('site_id');
    const type = searchParams.get('type');
    const workflowStatus = parseWorkflowStatus(
      searchParams.get('workflow_status'),
    );
    const published = searchParams.get('published');

    if (searchParams.get('workflow_status') && !workflowStatus) {
      return badRequest(
        `workflow_status must be one of ${VALID_WORKFLOW_STATUSES.join(', ')}`,
      );
    }

    const conditions: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    if (siteId) {
      const accessError = requireActorSiteAccess(actor, siteId);
      if (accessError) {
        return accessError;
      }

      conditions.push(`site_id = $${idx++}`);
      values.push(siteId);
    }

    if (type) {
      conditions.push(`type = $${idx++}`);
      values.push(type);
    }

    if (workflowStatus) {
      conditions.push(`workflow_status = $${idx++}`);
      values.push(workflowStatus);
    }

    if (published === 'true') {
      conditions.push('published_at IS NOT NULL');
    } else if (published === 'false') {
      conditions.push('published_at IS NULL');
    }

    idx = appendAccessibleSiteConstraint(actor, 'site_id', conditions, values, idx);

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await query<Report>(
      `SELECT * FROM reports ${where} ORDER BY COALESCE(finalized_at, generated_at) DESC`,
      values,
    );

    return ok(rows);
  } catch (err) {
    return serverError(err);
  }
});

// POST /api/reports
export const POST = requireAuth(async (session: SessionPayload, req: NextRequest) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'initiate_inspections');
    if (permissionError) {
      return permissionError;
    }
    if (!actor) {
      return badRequest('Unable to resolve the authenticated actor.');
    }

    const body: CreateReport = await req.json();

    if (!body.site_id) return badRequest('site_id is required');
    if (!body.name?.trim()) return badRequest('name is required');
    if (!body.type) return badRequest('type is required');

    const workflowStatus = parseWorkflowStatus(body.workflow_status ?? null) ?? 'draft';
    const accessError = requireActorSiteAccess(actor, body.site_id);
    if (accessError) {
      return accessError;
    }

    const { assignedInspectorUserId, error } = await resolveAssignedInspectorUserId(
      actor,
      body.site_id,
      body.assigned_inspector_user_id ?? undefined,
      workflowStatus,
    );
    if (error) {
      return error;
    }

    const rows = await query<Report>(
      `INSERT INTO reports (
         site_id,
         initiated_by_user_id,
         assigned_inspector_user_id,
         name,
         type,
         format,
         file_size,
         report_path,
         workflow_status,
         submitted_at,
         reviewed_at,
         reviewed_by_user_id,
         finalized_at,
         metadata
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
       RETURNING *`,
      [
        body.site_id,
        session.userId,
        assignedInspectorUserId,
        body.name.trim(),
        body.type,
        body.format ?? 'pdf',
        body.file_size ?? null,
        body.report_path ?? null,
        workflowStatus,
        body.submitted_at ??
          (workflowStatus === 'pending_review' ? new Date().toISOString() : null),
        body.reviewed_at ??
          (workflowStatus === 'reviewed' || workflowStatus === 'finalized'
            ? new Date().toISOString()
            : null),
        workflowStatus === 'reviewed' || workflowStatus === 'finalized'
          ? body.reviewed_by_user_id ?? session.userId
          : null,
        body.finalized_at ??
          (workflowStatus === 'finalized' ? new Date().toISOString() : null),
        body.metadata ?? {},
      ],
    );

    return created(rows[0]);
  } catch (err) {
    return serverError(err);
  }
});
