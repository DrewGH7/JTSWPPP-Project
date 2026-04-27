import { NextRequest } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { ok, notFound, badRequest, serverError } from '@/lib/api';
import { requireAuth, type RouteContext } from '@/lib/require-auth';
import type { Company, UpdateCompany } from '@/lib/types';

export const GET = requireAuth(async (_session, _req: NextRequest, { params }: RouteContext) => {
  try {
    const { id } = await params;
    const row = await queryOne<Company>('SELECT * FROM companies WHERE id = $1', [id]);
    if (!row) return notFound('Company not found');
    return ok(row);
  } catch (err) {
    return serverError(err);
  }
});

export const PUT = requireAuth(async (_session, req: NextRequest, { params }: RouteContext) => {
  try {
    const { id } = await params;
    const body: UpdateCompany = await req.json();

    if (!body.name?.trim()) return badRequest('name is required');

    const row = await queryOne<Company>(
      `UPDATE companies SET name = $1, updated_at = now() WHERE id = $2 RETURNING *`,
      [body.name.trim(), id],
    );

    if (!row) return notFound('Company not found');
    return ok(row);
  } catch (err) {
    return serverError(err);
  }
});

export const DELETE = requireAuth(async (_session, _req: NextRequest, { params }: RouteContext) => {
  try {
    const { id } = await params;
    const rows = await query<Company>('DELETE FROM companies WHERE id = $1 RETURNING *', [id]);
    if (!rows.length) return notFound('Company not found');
    return ok({ deleted: true, id });
  } catch (err) {
    return serverError(err);
  }
}, 'admin');
