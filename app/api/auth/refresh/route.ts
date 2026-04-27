import { NextRequest, NextResponse } from 'next/server';
import { clearAuthCookies, createAccessCookie, createRefreshCookie } from '@/lib/auth';
import { refreshAuthSession } from '@/lib/auth/session-lifecycle';
import { serverError } from '@/lib/api';

function clearAuthCookiesOnResponse(response: NextResponse): NextResponse {
    // Failed refresh attempts must clear stale cookies so the client does not loop on unusable credentials.
    for (const cookie of clearAuthCookies()) {
        response.cookies.set({ ...cookie, httpOnly: true, path: cookie.path });
    }

    return response;
}

// POST /api/auth/refresh
export async function POST(req: NextRequest) {
    try {
        const refreshToken = req.cookies.get('refresh_token')?.value;

        if (!refreshToken) {
            return NextResponse.json({ error: 'No refresh token' }, { status: 401 });
        }

        const refreshedSession = await refreshAuthSession(refreshToken);

        if (!refreshedSession.ok) {
            const message =
                refreshedSession.reason === 'missing_session_id'
                    ? 'Session upgrade required. Please sign in again.'
                    : refreshedSession.reason === 'refresh_token_reuse_detected'
                        ? 'Session revoked due to refresh token reuse. Please sign in again.'
                    : 'Invalid or expired refresh token';

            return clearAuthCookiesOnResponse(
                NextResponse.json({ error: message }, { status: 401 }),
            );
        }

        const response = NextResponse.json({
            data: {
                success: true,
                // Middleware reads this identity payload so it can continue the current request without duplicating DB logic.
                identity: refreshedSession.identity,
            },
        });
        response.cookies.set(createAccessCookie(refreshedSession.accessToken));
        response.cookies.set(
            createRefreshCookie(
                refreshedSession.refreshToken,
                refreshedSession.rememberSession,
            ),
        );

        return response;
    } catch (err) {
        return serverError(err);
    }
}
