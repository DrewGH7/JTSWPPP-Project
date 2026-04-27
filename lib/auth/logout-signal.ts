const CLIENT_LOGOUT_SIGNAL_KEY = 'jt-swppp.client-logout-requested-at'
export const CLIENT_LOGOUT_SIGNAL_TTL_MS = 60_000

function canUseStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
}

export function markClientLogoutRequested(now = Date.now()): void {
  if (!canUseStorage()) {
    return
  }

  window.localStorage.setItem(CLIENT_LOGOUT_SIGNAL_KEY, String(now))
}

export function clearClientLogoutRequested(): void {
  if (!canUseStorage()) {
    return
  }

  window.localStorage.removeItem(CLIENT_LOGOUT_SIGNAL_KEY)
}

export function wasClientLogoutRequestedRecently(now = Date.now()): boolean {
  if (!canUseStorage()) {
    return false
  }

  const rawValue = window.localStorage.getItem(CLIENT_LOGOUT_SIGNAL_KEY)
  if (!rawValue) {
    return false
  }

  const timestamp = Number(rawValue)
  if (!Number.isFinite(timestamp)) {
    clearClientLogoutRequested()
    return false
  }

  if (now - timestamp > CLIENT_LOGOUT_SIGNAL_TTL_MS) {
    clearClientLogoutRequested()
    return false
  }

  return true
}
