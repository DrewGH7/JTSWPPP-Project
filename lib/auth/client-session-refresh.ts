const REFRESH_ENDPOINT = '/api/auth/refresh'
export const AUTH_SESSION_LOST_EVENT = 'jt-swppp:auth-session-lost'

import { wasClientLogoutRequestedRecently } from '@/lib/auth/logout-signal'

let refreshRequestInFlight: Promise<boolean> | null = null

function notifySessionLost(): void {
  if (typeof window === 'undefined') {
    return
  }

  window.dispatchEvent(new Event(AUTH_SESSION_LOST_EVENT))
}

function isRefreshEndpointRequest(input: RequestInfo | URL): boolean {
  if (typeof input === 'string') {
    return input.includes(REFRESH_ENDPOINT)
  }

  if (input instanceof URL) {
    return input.pathname === REFRESH_ENDPOINT
  }

  return input.url.includes(REFRESH_ENDPOINT)
}

async function refreshBrowserSession(): Promise<boolean> {
  if (!refreshRequestInFlight) {
    refreshRequestInFlight = (async () => {
      try {
        const response = await fetch(REFRESH_ENDPOINT, {
          method: 'POST',
          cache: 'no-store',
          credentials: 'same-origin',
        })

        return response.ok
      } catch {
        return false
      } finally {
        refreshRequestInFlight = null
      }
    })()
  }

  return refreshRequestInFlight
}

// Protected browser fetches can survive access-token expiry by retrying once
// after the refresh cookie rotates the session. This keeps idle dashboard pages
// from surfacing transient 401s as hard auth failures.
export async function fetchWithSessionRefresh(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const response = await fetch(input, init)

  if (response.status !== 401 || isRefreshEndpointRequest(input)) {
    return response
  }

  // Intentional sign-out should not trigger a doomed refresh retry on the next
  // auth check while the app is redirecting back to the public login surface.
  if (wasClientLogoutRequestedRecently()) {
    return response
  }

  const refreshed = await refreshBrowserSession()

  if (!refreshed) {
    notifySessionLost()
    return response
  }

  return fetch(input, init)
}
