export const AUTH_SESSION_REVALIDATION_THROTTLE_MS = 60 * 1000
export const AUTH_SESSION_KEEPALIVE_INTERVAL_MS = 5 * 60 * 1000

export type AuthSessionRevalidationTrigger =
  | 'focus'
  | 'visibilitychange'
  | 'interval'

interface ShouldAttemptAuthSessionRevalidationInput {
  hasSession: boolean
  isHydrated: boolean
  visibilityState: DocumentVisibilityState
  trigger: AuthSessionRevalidationTrigger
  now: number
  lastAttemptAt: number | null
}

// Session revalidation should happen only after auth hydration, for signed-in users,
// and at a throttled cadence so focus/visibility events do not spam the backend.
export function shouldAttemptAuthSessionRevalidation(
  input: ShouldAttemptAuthSessionRevalidationInput,
): boolean {
  const {
    hasSession,
    isHydrated,
    visibilityState,
    trigger,
    now,
    lastAttemptAt,
  } = input

  if (!isHydrated || !hasSession) {
    return false
  }

  if (
    (trigger === 'interval' || trigger === 'visibilitychange') &&
    visibilityState !== 'visible'
  ) {
    return false
  }

  if (
    lastAttemptAt !== null &&
    now - lastAttemptAt < AUTH_SESSION_REVALIDATION_THROTTLE_MS
  ) {
    return false
  }

  return true
}
