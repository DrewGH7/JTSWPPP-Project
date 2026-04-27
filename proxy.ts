import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';

// Public auth endpoints must remain reachable without an existing access token.
const PUBLIC_API_ROUTES = [
  '/api/auth/login',
  '/api/auth/logout',
  '/api/auth/logout-all',
  '/api/auth/refresh',
  '/api/auth/signup',
  '/api/public',
];

function isPublicApiRoute(pathname: string) {
  return PUBLIC_API_ROUTES.some((route) => pathname.startsWith(route));
}

function isLiveStreamApiRoute(pathname: string) {
  return /^\/api\/cameras\/[^/]+\/live(?:\/|$)/.test(pathname);
}

function isManagerPrivilege(privilege: string): boolean {
  return privilege === 'admin' || privilege === 'super_admin';
}

export function splitSetCookieHeader(rawHeader: string): string[] {
  const trimmedHeader = rawHeader.trim();

  if (!trimmedHeader) {
    return [];
  }

  const cookies: string[] = [];
  let currentCookie = '';
  let inExpiresAttribute = false;

  for (let index = 0; index < trimmedHeader.length; index += 1) {
    const character = trimmedHeader[index];
    const remainingHeader = trimmedHeader.slice(index).toLowerCase();

    if (!inExpiresAttribute && remainingHeader.startsWith('expires=')) {
      inExpiresAttribute = true;
    }

    if (inExpiresAttribute && character === ';') {
      inExpiresAttribute = false;
    }

    if (
      character === ',' &&
      !inExpiresAttribute &&
      /^\s*[^=;,\s]+=/.test(trimmedHeader.slice(index + 1))
    ) {
      if (currentCookie.trim()) {
        cookies.push(currentCookie.trim());
      }
      currentCookie = '';
      continue;
    }

    currentCookie += character;
  }

  if (currentCookie.trim()) {
    cookies.push(currentCookie.trim());
  }

  return cookies;
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // In current staged rollout, the proxy protects API routes only.
  if (isPublicApiRoute(pathname)) {
    return NextResponse.next();
  }

  if (isLiveStreamApiRoute(pathname)) {
    return NextResponse.next();
  }

  const session = await getSessionFromRequest(req);

  if (!session) {
    // Browser fetches already centralize refresh and retry in
    // `fetchWithSessionRefresh`. Avoid duplicating refresh in the proxy because
    // concurrent API requests can otherwise race refresh-token rotation and
    // falsely trigger session-reuse revocation.
    return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });
  }

  // Only admins can create or delete users.
  if (
    pathname.startsWith('/api/users') &&
    !isManagerPrivilege(session.privilege) &&
    (req.method === 'POST' || req.method === 'DELETE')
  ) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  return NextResponse.next();
}

export const config = {
  // Temporary integration scope:
  // Keep the proxy on API routes only so frontend-only dashboard auth/demo flows
  // are not blocked by backend cookie requirements during staged integration.
  matcher: ['/api/:path*'],
};
