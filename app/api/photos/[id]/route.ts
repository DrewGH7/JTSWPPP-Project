import { NextRequest } from 'next/server';
import {
  getAuthenticatedActor,
  requireActorPermission,
  requireActorSiteAccess,
} from '@/lib/auth/resource-access';
import { queryOne, query } from '@/lib/db';
import { ok, notFound, serverError } from '@/lib/api';
import { requireAuth, type RouteContext } from '@/lib/require-auth';
import type { Photo, UpdatePhoto } from '@/lib/types';

export const GET = requireAuth(async (session, _req: NextRequest, { params }: RouteContext) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'view_assigned_job_sites');
    if (permissionError) {
      return permissionError;
    }

    const { id } = await params;
    const row = await queryOne<Photo>('SELECT * FROM photos WHERE id = $1', [id]);
    if (!row) return notFound('Photo not found');

    const accessError = requireActorSiteAccess(actor, row.site_id);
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
    const permissionError = requireActorPermission(actor, 'manage_job_sites');
    if (permissionError) {
      return permissionError;
    }

    const { id } = await params;
    const existingPhoto = await queryOne<Photo>('SELECT * FROM photos WHERE id = $1', [id]);
    if (!existingPhoto) return notFound('Photo not found');

    const accessError = requireActorSiteAccess(actor, existingPhoto.site_id);
    if (accessError) {
      return accessError;
    }

    const body: UpdatePhoto = await req.json();

    // Only caption is updatable after creation
    const row = await queryOne<Photo>(
      `UPDATE photos SET caption = $1 WHERE id = $2 RETURNING *`,
      [body.caption ?? null, id],
    );

    if (!row) return notFound('Photo not found');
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
    const existingPhoto = await queryOne<Photo>('SELECT * FROM photos WHERE id = $1', [id]);
    if (!existingPhoto) return notFound('Photo not found');

    const accessError = requireActorSiteAccess(actor, existingPhoto.site_id);
    if (accessError) {
      return accessError;
    }

    const rows = await query<Photo>('DELETE FROM photos WHERE id = $1 RETURNING id', [id]);
    if (!rows.length) return notFound('Photo not found');
    return ok({ deleted: true, id });
  } catch (err) {
    return serverError(err);
  }
});
