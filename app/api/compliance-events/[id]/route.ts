import { NextRequest } from 'next/server';
import {
  getAuthenticatedActor,
  requireActorPermission,
  requireActorSiteAccess,
} from '@/lib/auth/resource-access';
import { queryOne, query } from '@/lib/db';
import { ok, notFound, serverError } from '@/lib/api';
import { requireAuth, type RouteContext } from '@/lib/require-auth';
import type { ComplianceEvent, UpdateComplianceEvent } from '@/lib/types';

export const GET = requireAuth(async (session, _req: NextRequest, { params }: RouteContext) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'view_assigned_job_sites');
    if (permissionError) {
      return permissionError;
    }

    const { id } = await params;
    const row = await queryOne<ComplianceEvent>(
      'SELECT * FROM compliance_events WHERE id = $1',
      [id],
    );
    if (!row) return notFound('Compliance event not found');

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
    const existingEvent = await queryOne<ComplianceEvent>(
      'SELECT * FROM compliance_events WHERE id = $1',
      [id],
    );
    if (!existingEvent) return notFound('Compliance event not found');

    const accessError = requireActorSiteAccess(actor, existingEvent.site_id);
    if (accessError) {
      return accessError;
    }

    const body: UpdateComplianceEvent = await req.json();

    const fields: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    const allowed: (keyof UpdateComplianceEvent)[] = [
      'type', 'title', 'description', 'status', 'event_time',
    ];

    for (const key of allowed) {
      if (body[key] !== undefined) {
        fields.push(`${key} = $${idx++}`);
        values.push(body[key]);
      }
    }

    if (!fields.length) {
      return ok(existingEvent);
    }

    // Fix: touch updated_at (was missing)
    fields.push(`updated_at = now()`);
    values.push(id);

    const row = await queryOne<ComplianceEvent>(
      `UPDATE compliance_events SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`,
      values,
    );

    if (!row) return notFound('Compliance event not found');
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
    const existingEvent = await queryOne<ComplianceEvent>(
      'SELECT * FROM compliance_events WHERE id = $1',
      [id],
    );
    if (!existingEvent) return notFound('Compliance event not found');

    const accessError = requireActorSiteAccess(actor, existingEvent.site_id);
    if (accessError) {
      return accessError;
    }

    const rows = await query<ComplianceEvent>(
      'DELETE FROM compliance_events WHERE id = $1 RETURNING id',
      [id],
    );
    if (!rows.length) return notFound('Compliance event not found');
    return ok({ deleted: true, id });
  } catch (err) {
    return serverError(err);
  }
});
