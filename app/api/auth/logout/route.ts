import { NextRequest, NextResponse } from 'next/server';
import { clearAuthCookies, verifyAccessToken, verifyRefreshToken } from '@/lib/auth';
import { revokeAuthSession } from '@/lib/auth/session-store';
import { serverError } from '@/lib/api';

// POST /api/auth/logout
export async function POST(req: NextRequest) {
    try {
        const refreshToken = req.cookies.get('refresh_token')?.value;
        const accessToken = req.cookies.get('auth_token')?.value;

        const [refreshPayload, accessPayload] = await Promise.all([
            refreshToken ? verifyRefreshToken(refreshToken) : Promise.resolve(null),
            accessToken ? verifyAccessToken(accessToken) : Promise.resolve(null),
        ]);

        // Prefer the refresh payload because it is the durable session credential; access is used as a fallback.
        const sessionId = refreshPayload?.sid ?? accessPayload?.sid ?? null;

        // Revocation is what makes logout authoritative; cookie clearing alone is not sufficient.
        if (sessionId) {
            await revokeAuthSession({
                sessionId,
                reason: 'user initiated logout',
            });
        }

        const response = NextResponse.json({ data: { success: true } });

        for (const cookie of clearAuthCookies()) {
            response.cookies.set({ ...cookie, httpOnly: true, path: cookie.path });
        }

        return response;
    } catch (err) {
        return serverError(err);
    }
}
