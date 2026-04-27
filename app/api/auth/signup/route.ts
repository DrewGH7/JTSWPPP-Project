import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { queryOne, withDbTransaction } from '@/lib/db';
import { badRequest, serverError } from '@/lib/api';
import { createAccessCookie, createRefreshCookie } from '@/lib/auth';
import { getRequestSessionMetadata, issueAuthSession } from '@/lib/auth/session-lifecycle';
import type { CreateUser, User } from '@/lib/types';
import bcrypt from 'bcryptjs';

const PUBLIC_SIGNUP_ROLE = 'general_contractor';

type PublicSignupPayload = Omit<CreateUser, 'privilege' | 'sites_assigned'> & {
    privilege?: string;
    company_name?: string;
    company_phone?: string;
    remember?: boolean;
    sites_assigned?: string[];
};

// POST /api/auth/signup
export async function POST(req: NextRequest) {
    try {
        const body = (await req.json()) as PublicSignupPayload;
        const createdAt = new Date().toISOString();
        const userId = randomUUID();

        if (!body.first_name?.trim()) return badRequest('first_name is required');
        if (!body.last_name?.trim()) return badRequest('last_name is required');
        if (!body.email?.trim()) return badRequest('email is required');
        if (!body.company_name?.trim()) return badRequest('company_name is required');
        if (!body.pass) return badRequest('pass is required');

        const normalizedEmail = body.email.trim().toLowerCase();

        // Check for duplicate email
        const existing = await queryOne<{ uuid: string }>(
            `SELECT uuid FROM "Users" WHERE email = $1`,
            [normalizedEmail],
        );
        if (existing) {
            return NextResponse.json({ error: 'Email is already registered' }, { status: 409 });
        }

        const hashed = await bcrypt.hash(body.pass, 12);

        const user = await withDbTransaction(async (client) => {
            const companyResult = await client.query<{ id: string }>(
                `INSERT INTO companies (
           name,
           contact_name,
           contact_email,
           contact_phone,
           metadata
         ) VALUES ($1,$2,$3,$4,$5)
         RETURNING id`,
                [
                    body.company_name?.trim(),
                    `${body.first_name.trim()} ${body.last_name.trim()}`.trim(),
                    normalizedEmail,
                    body.company_phone?.trim() || null,
                    { source: 'public_signup' },
                ],
            );

            const companyId = companyResult.rows[0]?.id;
            if (!companyId) {
                throw new Error('Company insert returned no row');
            }

            const userResult = await client.query<User & { uuid: string }>(
                `INSERT INTO "Users" (
           uuid,
           first_name,
           last_name,
           privilege,
           created_at,
           email,
           pass,
           company_id,
           account_status,
           sites_assigned
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         RETURNING uuid, first_name, last_name, privilege, created_at, company_id, account_status, sites_assigned, email`,
                [
                    userId,
                    body.first_name.trim(),
                    body.last_name.trim(),
                    PUBLIC_SIGNUP_ROLE,
                    createdAt,
                    normalizedEmail,
                    hashed,
                    companyId,
                    'pending',
                    null,
                ],
            );

            return userResult.rows[0] ?? null;
        });

        if (!user) return serverError(new Error('Insert returned no row'));

        const sessionMetadata = getRequestSessionMetadata(req);
        const issuedSession = await issueAuthSession({
            userId: user.uuid,
            email: user.email,
            privilege: user.privilege,
            rememberSession: body.remember === true,
            userAgent: sessionMetadata.userAgent,
            ipAddress: sessionMetadata.ipAddress,
        });

        const response = NextResponse.json({ data: { user } }, { status: 201 });
        response.cookies.set(createAccessCookie(issuedSession.accessToken));
        response.cookies.set(
            createRefreshCookie(issuedSession.refreshToken, issuedSession.rememberSession),
        );

        return response;
    } catch (err) {
        return serverError(err);
    }
}
