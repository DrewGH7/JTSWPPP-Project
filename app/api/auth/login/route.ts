import { NextRequest, NextResponse } from 'next/server';
import { queryOne } from '@/lib/db';
import { createAccessCookie, createRefreshCookie } from '@/lib/auth';
import { getRequestSessionMetadata, issueAuthSession } from '@/lib/auth/session-lifecycle';
import { badRequest, serverError } from '@/lib/api';
import bcrypt from 'bcryptjs';

interface UserRow {
    uuid: string;
    email: string;
    pass: string;
    privilege: string;
    first_name: string;
    last_name: string;
    company_id: string | null;
    account_status: 'pending' | 'active' | 'disabled' | null;
    disabled_at: string | null;
}

// POST /api/auth/login
export async function POST(req: NextRequest) {
    try {
        const { email, password, remember } = await req.json();

        if (!email?.trim()) return badRequest('email is required');
        if (!password) return badRequest('password is required');

        // 1. Look up user by email
        const user = await queryOne<UserRow>(
            `SELECT uuid, email, pass, privilege, first_name, last_name, company_id, account_status, disabled_at
       FROM "Users" WHERE email = $1`,
            [email.trim().toLowerCase()],
        );

        // 2. Compare password (timing-safe — always run bcrypt even if user not found)
        // The dummy hash is a real bcrypt hash so bcryptjs always takes the same time.
        const dummyHash = '$2b$12$GXDqJYCqWFRvtfMhKIuRAuHH/kPKnjO3MQTP.gJeGE0F0VrASGnpq';
        const isValid = await bcrypt.compare(password, user?.pass ?? dummyHash);

        if (!user || !isValid) {
            return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
        }

        // Disabled accounts must not receive fresh sessions even if the password is still valid.
        if (user.disabled_at || user.account_status === 'disabled') {
            return NextResponse.json({ error: 'Account is disabled' }, { status: 403 });
        }

        // Request metadata is recorded on the session row for future auditability and device-management features.
        const sessionMetadata = getRequestSessionMetadata(req);
        const issuedSession = await issueAuthSession({
            userId: user.uuid,
            email: user.email,
            privilege: user.privilege,
            rememberSession: remember === true,
            userAgent: sessionMetadata.userAgent,
            ipAddress: sessionMetadata.ipAddress,
        });

        // 4. Set httpOnly cookies and return safe user data
        const response = NextResponse.json({
            data: {
                user: {
                    uuid: user.uuid,
                    email: user.email,
                    first_name: user.first_name,
                    last_name: user.last_name,
                    privilege: user.privilege,
                    company_id: user.company_id,
                    account_status: user.account_status,
                },
            },
        });

        response.cookies.set(createAccessCookie(issuedSession.accessToken));
        response.cookies.set(
            createRefreshCookie(issuedSession.refreshToken, issuedSession.rememberSession),
        );

        return response;
    } catch (err) {
        return serverError(err);
    }
}
