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
import type { Photo, CreatePhoto, SessionPayload } from '@/lib/types';

// GET /api/photos?site_id=...&camera_id=...
export const GET = requireAuth(async (session: SessionPayload, req: NextRequest) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'view_assigned_job_sites');
    if (permissionError) {
      return permissionError;
    }

    const { searchParams } = new URL(req.url);
    const siteId = searchParams.get('site_id');
    const cameraId = searchParams.get('camera_id');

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
    if (cameraId) { conditions.push(`camera_id = $${idx++}`); values.push(cameraId); }

    idx = appendAccessibleSiteConstraint(actor, 'site_id', conditions, values, idx);

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await query<Photo>(
      `SELECT * FROM photos ${where} ORDER BY taken_at DESC`,
      values,
    );

    return ok(rows);
  } catch (err) {
    return serverError(err);
  }
});

// POST /api/photos
export const POST = requireAuth(async (session: SessionPayload, req: NextRequest) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'manage_job_sites');
    if (permissionError) {
      return permissionError;
    }

    const body: CreatePhoto = await req.json();

    if (!body.site_id) return badRequest('site_id is required');
    if (!body.url?.trim()) return badRequest('url is required');

    const accessError = requireActorSiteAccess(actor, body.site_id);
    if (accessError) {
      return accessError;
    }

    const rows = await query<Photo>(
      `INSERT INTO photos (site_id, camera_id, url, caption, taken_at)
       VALUES ($1,$2,$3,$4,$5)
       RETURNING *`,
      [
        body.site_id,
        body.camera_id ?? null,
        body.url.trim(),
        body.caption ?? null,
        body.taken_at ?? new Date().toISOString(),
      ],
    );

    return created(rows[0]);
  } catch (err) {
    return serverError(err);
  }
});
