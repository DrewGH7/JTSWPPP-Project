import type { ClientSession, SessionUser, UserRole } from '@/types'

// Browser key for persisting client-only auth state.
const SESSION_STORAGE_KEY = 'jt-swppp.client-session.v1'

// Session durations based on "remember me" choice.
const REMEMBER_SESSION_DAYS = 30
const DEFAULT_SESSION_HOURS = 8

// Mirrors session TTL in local storage so the UI can expire stale mirrored state without reading cookies.
function getExpiryDate(remember: boolean): string {
  const now = new Date()
  if (remember) {
    now.setDate(now.getDate() + REMEMBER_SESSION_DAYS)
  } else {
    now.setHours(now.getHours() + DEFAULT_SESSION_HOURS)
  }
  return now.toISOString()
}

// Builds the session object shape shared by AuthProvider and UI guards.
export function buildClientSession(
  user: SessionUser,
  remember: boolean
): ClientSession {
  return {
    user,
    remember,
    expiresAt: getExpiryDate(remember),
  }
}

// Returns true when a session has passed its TTL.
export function isSessionExpired(session: ClientSession): boolean {
  return new Date(session.expiresAt).getTime() <= Date.now()
}

// Saves the current session in browser storage for page refresh persistence.
export function saveClientSession(session: ClientSession): void {
  if (typeof window === 'undefined') {
    return
  }
  window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session))
}

// Clears local session state during logout and on invalid/expired sessions.
export function clearClientSession(): void {
  if (typeof window === 'undefined') {
    return
  }
  window.localStorage.removeItem(SESSION_STORAGE_KEY)
}

// Loads a valid session from storage and auto-clears stale or invalid entries.
export function loadClientSession(): ClientSession | null {
  if (typeof window === 'undefined') {
    return null
  }

  const rawSession = window.localStorage.getItem(SESSION_STORAGE_KEY)
  if (!rawSession) {
    return null
  }

  try {
    const parsed = JSON.parse(rawSession) as ClientSession
    if (isSessionExpired(parsed)) {
      clearClientSession()
      return null
    }
    return parsed
  } catch {
    clearClientSession()
    return null
  }
}

// Role-to-route mapping for first-login navigation behavior.
export function getDefaultRouteForRole(role: UserRole): string {
  if (role === 'super_admin') {
    return '/dashboard'
  }
  if (role === 'admin') {
    return '/dashboard'
  }
  if (role === 'inspector') {
    return '/dashboard'
  }
  if (role === 'general_contractor') {
    return '/dashboard'
  }
  return '/dashboard'
}
