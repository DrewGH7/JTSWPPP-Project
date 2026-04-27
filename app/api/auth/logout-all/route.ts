import { NextResponse } from 'next/server';

import { clearAuthCookies } from '@/lib/auth';
import { revokeAllAuthSessionsForUser } from '@/lib/auth/session-store';
import { requireAuth } from '@/lib/require-auth';

export const POST = requireAuth(async (session) => {
    // Logout-all is intentionally user-scoped here; future admin/session tooling can add cross-user revocation paths.
    await revokeAllAuthSessionsForUser(
        session.userId,
        'user initiated logout from all devices',
    );

    const response = NextResponse.json({ data: { success: true } });

    for (const cookie of clearAuthCookies()) {
        response.cookies.set({ ...cookie, httpOnly: true, path: cookie.path });
    }

    return response;
});
