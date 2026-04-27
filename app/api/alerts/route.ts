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
import type { Alert, CreateAlert, SessionPayload } from '@/lib/types';

// GET /api/alerts?site_id=...&status=...&severity=...
export const GET = requireAuth(async (session: SessionPayload, req: NextRequest) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'view_assigned_job_sites');
    if (permissionError) {
      return permissionError;
    }

    const { searchParams } = new URL(req.url);
    const siteId = searchParams.get('site_id');
    const status = searchParams.get('status');
    const severity = searchParams.get('severity');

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
    if (status) { conditions.push(`status = $${idx++}`); values.push(status); }
    if (severity) { conditions.push(`severity = $${idx++}`); values.push(severity); }

    idx = appendAccessibleSiteConstraint(actor, 'site_id', conditions, values, idx);

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await query<Alert>(
      `SELECT * FROM alerts ${where} ORDER BY created_at DESC`,
      values,
    );

    return ok(rows);
  } catch (err) {
    return serverError(err);
  }
});

// POST /api/alerts
export const POST = requireAuth(async (session: SessionPayload, req: NextRequest) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'manage_job_sites');
    if (permissionError) {
      return permissionError;
    }

    const body: CreateAlert = await req.json();

    if (!body.site_id) return badRequest('site_id is required');
    if (!body.type) return badRequest('type is required');
    if (!body.severity) return badRequest('severity is required');
    if (!body.title?.trim()) return badRequest('title is required');

    const accessError = requireActorSiteAccess(actor, body.site_id);
    if (accessError) {
      return accessError;
    }

    const rows = await query<Alert>(
      `INSERT INTO alerts (
         site_id, camera_id, type, severity, title,
         description, status, image_url
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING *`,
      [
        body.site_id,
        body.camera_id ?? null,
        body.type,
        body.severity,
        body.title.trim(),
        body.description ?? null,
        body.status ?? 'active',
        body.image_url ?? null,
      ],
    );

    return created(rows[0]);
  } catch (err) {
    return serverError(err);
  }
});
