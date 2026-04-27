import { NextRequest } from 'next/server';
import { query } from '@/lib/db';
import { ok, created, badRequest, forbidden, serverError } from '@/lib/api';
import { getAuthenticatedActor } from '@/lib/auth/resource-access';
import { requireAuth } from '@/lib/require-auth';
import type { Company, CreateCompany } from '@/lib/types';

// GET /api/companies
export const GET = requireAuth(async (session) => {
  try {
    const actor = await getAuthenticatedActor(session);
    if (!actor || (actor.role !== 'super_admin' && actor.role !== 'admin')) {
      return forbidden('Forbidden');
    }

    const rows =
      actor.role === 'super_admin'
        ? await query<Company>('SELECT * FROM companies ORDER BY name')
        : actor.companyId
          ? await query<Company>(
              'SELECT * FROM companies WHERE id = $1 ORDER BY name',
              [actor.companyId],
            )
          : [];

    return ok(rows);
  } catch (err) {
    return serverError(err);
  }
});

// POST /api/companies  (super admin only)
export const POST = requireAuth(async (session, req: NextRequest) => {
  try {
    const actor = await getAuthenticatedActor(session);
    if (!actor || actor.role !== 'super_admin') {
      return forbidden('Forbidden');
    }

    const body: CreateCompany = await req.json();

    if (!body.name?.trim()) return badRequest('name is required');

    const rows = await query<Company>(
      `INSERT INTO companies (name)
       VALUES ($1)
       RETURNING *`,
      [body.name.trim()],
    );

    return created(rows[0]);
  } catch (err) {
    return serverError(err);
  }
});
