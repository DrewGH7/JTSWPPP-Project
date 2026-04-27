'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { usePathname } from 'next/navigation'
import {
  buildClientSession,
  clearClientSession,
  loadClientSession,
  saveClientSession,
} from '@/lib/auth/session'
import {
  AUTH_SESSION_LOST_EVENT,
  fetchWithSessionRefresh,
} from '@/lib/auth/client-session-refresh'
import { toSessionUserFromBackend, type BackendAuthUser } from '@/lib/auth/backend-session'
import {
  clearClientLogoutRequested,
  markClientLogoutRequested,
  wasClientLogoutRequestedRecently,
} from '@/lib/auth/logout-signal'
import {
  AUTH_SESSION_KEEPALIVE_INTERVAL_MS,
  shouldAttemptAuthSessionRevalidation,
  type AuthSessionRevalidationTrigger,
} from '@/lib/auth/session-revalidation'
import { shouldAllowRefreshDuringSessionHydration } from '@/lib/auth/session-hydration'
import type { ClientSession, SessionUser } from '@/types'

interface LoginInput {
  email: string
  password: string
  remember: boolean
}

interface LoginResult {
  success: boolean
  user?: SessionUser
  error?: string
}

interface AuthContextValue {
  session: ClientSession | null
  user: SessionUser | null
  isAuthenticated: boolean
  isHydrated: boolean
  login: (input: LoginInput) => Promise<LoginResult>
  logout: () => void
  grantSiteAccess: (siteId: string) => void
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

interface ApiErrorPayload {
  error?: string
}

interface LoginSuccessPayload {
  user?: BackendAuthUser
}

// Small response helpers keep route handlers free to return `{ error }` or `{ data }`.
function getApiErrorMessage(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') {
    return null
  }
  return (payload as ApiErrorPayload).error ?? null
}

function extractApiData<T>(payload: unknown): T | null {
  if (!payload || typeof payload !== 'object' || !('data' in payload)) {
    return null
  }
  return (payload as { data: T }).data ?? null
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const [session, setSession] = useState<ClientSession | null>(null)
  const [isHydrated, setIsHydrated] = useState(false)
  const lastRevalidationAttemptAtRef = useRef<number | null>(null)
  const sessionRevalidationInFlightRef = useRef<Promise<void> | null>(null)

  // Converts backend identity to the UI session shape while preserving remember semantics.
  const buildSessionFromServerUser = useCallback(
    (serverUser: BackendAuthUser, remember: boolean): ClientSession => {
      const sessionUser = toSessionUserFromBackend(serverUser)
      return buildClientSession(sessionUser, remember)
    },
    []
  )

  // Canonical auth-read path. If backend says 401, client must treat user as signed out.
  const fetchServerSessionUser = useCallback(
    async ({ allowRefresh = true }: { allowRefresh?: boolean } = {}): Promise<BackendAuthUser | null> => {
      if (wasClientLogoutRequestedRecently()) {
        return null
      }

      const requestInit: RequestInit = {
        method: 'GET',
        cache: 'no-store',
        credentials: 'same-origin',
      }

      const response = allowRefresh
        ? await fetchWithSessionRefresh('/api/auth/me', requestInit)
        : await fetch('/api/auth/me', requestInit)

      const payload = await response.json().catch(() => ({}))

      if (response.status === 401) {
        return null
      }

      if (!response.ok) {
        throw new Error(getApiErrorMessage(payload) || 'Unable to verify session.')
      }

      const backendUser = extractApiData<BackendAuthUser>(payload)
      if (!backendUser) {
        throw new Error('Malformed session response from /api/auth/me.')
      }

      return backendUser
    },
    []
  )

  const clearSessionState = useCallback(() => {
    clearClientSession()
    setSession(null)
    lastRevalidationAttemptAtRef.current = null
  }, [])

  const syncSessionFromServer = useCallback(
    async (
      remember: boolean,
      { allowRefresh = true }: { allowRefresh?: boolean } = {}
    ): Promise<ClientSession | null> => {
      const serverUser = await fetchServerSessionUser({ allowRefresh })

      if (!serverUser) {
        clearSessionState()
        return null
      }

      const nextSession = buildSessionFromServerUser(serverUser, remember)
      saveClientSession(nextSession)
      clearClientLogoutRequested()
      setSession(nextSession)
      return nextSession
    },
    [buildSessionFromServerUser, clearSessionState, fetchServerSessionUser],
  )

  const revalidateSession = useCallback(
    async (trigger: AuthSessionRevalidationTrigger): Promise<void> => {
      const now = Date.now()
      const visibilityState =
        typeof document === 'undefined' ? 'visible' : document.visibilityState

      if (
        !shouldAttemptAuthSessionRevalidation({
          hasSession: Boolean(session),
          isHydrated,
          visibilityState,
          trigger,
          now,
          lastAttemptAt: lastRevalidationAttemptAtRef.current,
        })
      ) {
        return
      }

      if (sessionRevalidationInFlightRef.current) {
        return sessionRevalidationInFlightRef.current
      }

      lastRevalidationAttemptAtRef.current = now

      sessionRevalidationInFlightRef.current = (async () => {
        try {
          await syncSessionFromServer(session?.remember ?? false)
        } catch {
          clearSessionState()
        } finally {
          sessionRevalidationInFlightRef.current = null
        }
      })()

      return sessionRevalidationInFlightRef.current
    },
    [clearSessionState, isHydrated, session, syncSessionFromServer],
  )

  // Hydrates auth from backend cookie session (source of truth), then mirrors to local storage.
  useEffect(() => {
    const hydrate = async () => {
      try {
        const storedSession = loadClientSession()
        if (!storedSession && wasClientLogoutRequestedRecently()) {
          clearSessionState()
          return
        }

        const remember = storedSession?.remember ?? false
        const nextSession = await syncSessionFromServer(remember, {
          allowRefresh: shouldAllowRefreshDuringSessionHydration({
            pathname,
            hasStoredSession: Boolean(storedSession),
          }),
        })

        if (!nextSession) {
          return
        }
      } catch {
        // Fail closed: if session validation fails, clear client auth state.
        clearSessionState()
      } finally {
        setIsHydrated(true)
      }
    }

    void hydrate()
  }, [clearSessionState, pathname, syncSessionFromServer])

  useEffect(() => {
    const handleSessionLost = () => {
      clearSessionState()
    }

    window.addEventListener(AUTH_SESSION_LOST_EVENT, handleSessionLost)

    return () => {
      window.removeEventListener(AUTH_SESSION_LOST_EVENT, handleSessionLost)
    }
  }, [clearSessionState])

  // Long-lived dashboard tabs need proactive revalidation so the next burst of
  // gated API calls does not discover access expiry all at once.
  useEffect(() => {
    if (!session || !isHydrated) {
      return
    }

    const handleWindowFocus = () => {
      void revalidateSession('focus')
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void revalidateSession('visibilitychange')
      }
    }

    const intervalId = window.setInterval(() => {
      void revalidateSession('interval')
    }, AUTH_SESSION_KEEPALIVE_INTERVAL_MS)

    window.addEventListener('focus', handleWindowFocus)
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      window.clearInterval(intervalId)
      window.removeEventListener('focus', handleWindowFocus)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [isHydrated, revalidateSession, session])

  // Performs backend login, then hydrates user/role scope from /api/auth/me.
  const login = useCallback(
    async ({ email, password, remember }: LoginInput): Promise<LoginResult> => {
      try {
        // Step 1: authenticate and let server set httpOnly cookies.
        const response = await fetch('/api/auth/login', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: email.trim(),
            password: password.trim(),
            // The backend uses this flag to choose the refresh-session lifetime.
            remember,
          }),
        })

        const payload = await response.json().catch(() => ({}))

        if (!response.ok) {
          return {
            success: false,
            error: getApiErrorMessage(payload) || 'Invalid email or password.',
          }
        }

        // Validate login response shape early to catch backend contract drift.
        const loginData = extractApiData<LoginSuccessPayload>(payload)
        if (!loginData?.user) {
          return {
            success: false,
            error: 'Malformed login response from /api/auth/login.',
          }
        }

        // An explicit login should override any recent client-side logout suppression.
        clearClientLogoutRequested()

        // Step 2: immediately re-read `/api/auth/me` as the canonical session payload.
        // This prevents relying on possibly partial login response fields.
        const nextSession = await syncSessionFromServer(remember)
        if (!nextSession) {
          return {
            success: false,
            error: 'Login succeeded but session is unavailable.',
          }
        }

        return {
          success: true,
          user: nextSession.user,
        }
      } catch (error) {
        return {
          success: false,
          error:
            error instanceof Error
              ? error.message
              : 'Unable to sign in due to an unexpected error.',
        }
      }
    },
    [syncSessionFromServer]
  )

  // Clears server cookies and local auth mirror for sign-out actions.
  const logout = useCallback(() => {
    markClientLogoutRequested()

    // Fire-and-forget: local state should still clear even if network fails.
    void fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
    }).catch(() => {
      // Ignore network failures during logout; local session is still cleared.
    })

    clearSessionState()
  }, [clearSessionState])

  // BACKEND-MOCK: frontend-only assignment propagation so newly created sites are visible
  // to the creator without waiting for backend assignment persistence.
  const grantSiteAccess = useCallback((siteId: string) => {
    if (!siteId) {
      return
    }

    setSession((previousSession) => {
      if (!previousSession) {
        return previousSession
      }

      if (
        previousSession.user.role === 'super_admin' ||
        previousSession.user.assignedSiteIds.includes(siteId)
      ) {
        return previousSession
      }

      const nextSession: ClientSession = {
        ...previousSession,
        user: {
          ...previousSession.user,
          assignedSiteIds: [...previousSession.user.assignedSiteIds, siteId],
        },
      }

      saveClientSession(nextSession)
      return nextSession
    })
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      isAuthenticated: Boolean(session),
      isHydrated,
      login,
      logout,
      grantSiteAccess,
    }),
    [grantSiteAccess, isHydrated, login, logout, session]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// Shared hook to consume auth state without repeating undefined checks.
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider.')
  }
  return context
}
