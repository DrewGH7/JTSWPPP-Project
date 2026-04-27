import { NextRequest } from 'next/server';

import {
  getAuthenticatedActor,
  requireActorPermission,
  requireActorSiteAccess,
} from '@/lib/auth/resource-access';
import { notFound, ok, serverError } from '@/lib/api';
import { query, queryOne } from '@/lib/db';
import { requireAuth, type RouteContext } from '@/lib/require-auth';
import type { Site, User } from '@/lib/types';

// GET /api/sites/[id]/users
export const GET = requireAuth(async (session, _req: NextRequest, { params }: RouteContext) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'view_assigned_job_sites');
    if (permissionError) {
      return permissionError;
    }

    const { id } = await params;
    const site = await queryOne<Site>('SELECT id FROM sites WHERE id = $1', [id]);
    if (!site) return notFound('Site not found');

    const accessError = requireActorSiteAccess(actor, id);
    if (accessError) {
      return accessError;
    }

    const rows = await query<User>(
       `SELECT
         uuid,
         first_name,
         last_name,
         privilege,
         created_at,
         company_id,
         sites_assigned,
         email,
         account_status,
         disabled_at
       FROM "Users"
       WHERE $1::uuid = ANY(COALESCE(sites_assigned, ARRAY[]::uuid[]))
       ORDER BY last_name, first_name`,
      [id],
    );

    return ok(rows);
  } catch (err) {
    return serverError(err);
  }
});
