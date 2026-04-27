import { NextRequest } from 'next/server';
import {
  getAuthenticatedActor,
  requireActorPermission,
  requireActorSiteAccess,
} from '@/lib/auth/resource-access';
import { queryOne, query } from '@/lib/db';
import { ok, notFound, serverError } from '@/lib/api';
import { requireAuth, type RouteContext } from '@/lib/require-auth';
import type { Alert, UpdateAlert } from '@/lib/types';

export const GET = requireAuth(async (session, _req: NextRequest, { params }: RouteContext) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'view_assigned_job_sites');
    if (permissionError) {
      return permissionError;
    }

    const { id } = await params;
    const row = await queryOne<Alert>('SELECT * FROM alerts WHERE id = $1', [id]);
    if (!row) return notFound('Alert not found');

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
    const existingAlert = await queryOne<Alert>('SELECT * FROM alerts WHERE id = $1', [id]);
    if (!existingAlert) return notFound('Alert not found');

    const accessError = requireActorSiteAccess(actor, existingAlert.site_id);
    if (accessError) {
      return accessError;
    }

    const body: UpdateAlert = await req.json();

    const fields: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    const allowed: (keyof UpdateAlert)[] = [
      'camera_id', 'type', 'severity', 'title',
      'description', 'status', 'image_url',
    ];

    for (const key of allowed) {
      if (body[key] !== undefined) {
        fields.push(`${key} = $${idx++}`);
        values.push(body[key]);
      }
    }

    if (!fields.length) {
      return ok(existingAlert);
    }

    fields.push(`updated_at = now()`);
    values.push(id);

    const row = await queryOne<Alert>(
      `UPDATE alerts SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`,
      values,
    );

    if (!row) return notFound('Alert not found');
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
    const existingAlert = await queryOne<Alert>('SELECT * FROM alerts WHERE id = $1', [id]);
    if (!existingAlert) return notFound('Alert not found');

    const accessError = requireActorSiteAccess(actor, existingAlert.site_id);
    if (accessError) {
      return accessError;
    }

    const rows = await query<Alert>('DELETE FROM alerts WHERE id = $1 RETURNING id', [id]);
    if (!rows.length) return notFound('Alert not found');
    return ok({ deleted: true, id });
  } catch (err) {
    return serverError(err);
  }
});
