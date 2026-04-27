import { NextRequest } from 'next/server';
import {
  appendAccessibleSiteConstraint,
  getAuthenticatedActor,
  requireActorPermission,
  requireActorSiteAccess,
} from '@/lib/auth/resource-access';
import { query } from '@/lib/db';
import { ok, created, badRequest, serverError } from '@/lib/api';
import { requireAuth } from '@/lib/require-auth';
import type { ComplianceEvent, CreateComplianceEvent, SessionPayload } from '@/lib/types';

// GET /api/compliance-events?site_id=...&type=...&status=...
export const GET = requireAuth(async (session: SessionPayload, req: NextRequest) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'view_assigned_job_sites');
    if (permissionError) {
      return permissionError;
    }

    const { searchParams } = new URL(req.url);
    const siteId = searchParams.get('site_id');
    const type = searchParams.get('type');
    const status = searchParams.get('status');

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
    if (type) { conditions.push(`type = $${idx++}`); values.push(type); }
    if (status) { conditions.push(`status = $${idx++}`); values.push(status); }

    idx = appendAccessibleSiteConstraint(actor, 'site_id', conditions, values, idx);

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await query<ComplianceEvent>(
      `SELECT * FROM compliance_events ${where} ORDER BY event_time DESC`,
      values,
    );

    return ok(rows);
  } catch (err) {
    return serverError(err);
  }
});

// POST /api/compliance-events
export const POST = requireAuth(async (session: SessionPayload, req: NextRequest) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'manage_job_sites');
    if (permissionError) {
      return permissionError;
    }

    const body: CreateComplianceEvent = await req.json();

    if (!body.site_id) return badRequest('site_id is required');
    if (!body.type) return badRequest('type is required');
    if (!body.title?.trim()) return badRequest('title is required');

    const accessError = requireActorSiteAccess(actor, body.site_id);
    if (accessError) {
      return accessError;
    }

    const rows = await query<ComplianceEvent>(
      `INSERT INTO compliance_events (
         site_id, type, title, description, status, event_time
       ) VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING *`,
      [
        body.site_id,
        body.type,
        body.title.trim(),
        body.description ?? null,
        body.status ?? 'info',
        body.event_time ?? new Date().toISOString(),
      ],
    );

    return created(rows[0]);
  } catch (err) {
    return serverError(err);
  }
});
