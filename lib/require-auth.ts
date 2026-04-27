import { getSession, type SessionPayload } from '@/lib/auth';
import { validateActiveAccessSession } from '@/lib/auth/session-lifecycle';
import { NextRequest, NextResponse } from 'next/server';

// The shape Next.js 16 passes as the second argument to every route handler
export type RouteContext<
  Params extends Record<string, string | string[]> = Record<string, string>,
> = { params: Promise<Params> };

// What a protected route handler looks like internally.
// Handlers may use all three args or ignore trailing ones — TypeScript allows fewer params.
type AuthedHandler<
  Params extends Record<string, string | string[]> = Record<string, string>,
> = (
  session: SessionPayload,
  req: NextRequest,
  ctx: RouteContext<Params>,
) => Promise<NextResponse>;

function hasRequiredPrivilege(
  actorPrivilege: string,
  requiredPrivilege: string,
): boolean {
  if (actorPrivilege === requiredPrivilege) {
    return true;
  }

  if (requiredPrivilege === 'admin' && actorPrivilege === 'super_admin') {
    return true;
  }

  return false;
}

/**
 * Wraps a route handler and injects the verified session as the first argument.
 * The returned function matches the signature Next.js 16 expects for route handlers.
 *
 * @example
 * export const GET = requireAuth(async (session, req) => {
 *   return ok({ userId: session.userId });
 * });
 *
 * @example — with privilege check
 * export const DELETE = requireAuth(async (session, req, ctx) => {
 *   const { id } = await ctx.params;
 *   return ok({ deleted: true });
 * }, 'admin');
 */
export function requireAuth<
  Params extends Record<string, string | string[]> = Record<string, string>,
>(
  handler: AuthedHandler<Params>,
  requiredPrivilege?: string,
) {
  return async (
    req: NextRequest,
    ctx: RouteContext<Params>,
  ): Promise<NextResponse> => {
    const session = await getSession();

    if (!session) {
      return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });
    }

    const activeSession = await validateActiveAccessSession(session);

    if (!activeSession.ok) {
      const message =
        activeSession.reason === 'missing_session_id'
          ? 'Session upgrade required. Please sign in again.'
          : 'Unauthenticated';

      // Protected routes now fail immediately for revoked or missing DB sessions instead of waiting for JWT expiry.
      return NextResponse.json({ error: message }, { status: 401 });
    }

    if (
      requiredPrivilege &&
      !hasRequiredPrivilege(activeSession.session.privilege, requiredPrivilege)
    ) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    return handler(activeSession.session, req, ctx);
  };
}
