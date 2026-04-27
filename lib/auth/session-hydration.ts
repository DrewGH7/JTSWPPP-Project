const PUBLIC_AUTH_ROUTES = new Set(['/login', '/signup', '/forgot-password'])

export function isPublicAuthRoute(pathname?: string | null): boolean {
  if (!pathname) {
    return false
  }

  return PUBLIC_AUTH_ROUTES.has(pathname)
}

export function shouldAllowRefreshDuringSessionHydration({
  pathname,
  hasStoredSession,
}: {
  pathname?: string | null
  hasStoredSession: boolean
}): boolean {
  if (hasStoredSession) {
    return true
  }

  return !isPublicAuthRoute(pathname)
}
