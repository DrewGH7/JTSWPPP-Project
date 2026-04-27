import { describe, expect, it } from 'vitest'

import {
  AUTH_SESSION_REVALIDATION_THROTTLE_MS,
  shouldAttemptAuthSessionRevalidation,
} from '@/lib/auth/session-revalidation'

describe('shouldAttemptAuthSessionRevalidation', () => {
  it('skips revalidation before auth hydration or without a signed-in session', () => {
    expect(
      shouldAttemptAuthSessionRevalidation({
        hasSession: false,
        isHydrated: true,
        visibilityState: 'visible',
        trigger: 'focus',
        now: 10_000,
        lastAttemptAt: null,
      }),
    ).toBe(false)

    expect(
      shouldAttemptAuthSessionRevalidation({
        hasSession: true,
        isHydrated: false,
        visibilityState: 'visible',
        trigger: 'focus',
        now: 10_000,
        lastAttemptAt: null,
      }),
    ).toBe(false)
  })

  it('skips interval and visibility revalidation while the document is hidden', () => {
    expect(
      shouldAttemptAuthSessionRevalidation({
        hasSession: true,
        isHydrated: true,
        visibilityState: 'hidden',
        trigger: 'interval',
        now: 10_000,
        lastAttemptAt: null,
      }),
    ).toBe(false)

    expect(
      shouldAttemptAuthSessionRevalidation({
        hasSession: true,
        isHydrated: true,
        visibilityState: 'hidden',
        trigger: 'visibilitychange',
        now: 10_000,
        lastAttemptAt: null,
      }),
    ).toBe(false)
  })

  it('allows visible focus and interval revalidation after the throttle window', () => {
    expect(
      shouldAttemptAuthSessionRevalidation({
        hasSession: true,
        isHydrated: true,
        visibilityState: 'visible',
        trigger: 'focus',
        now: 10_000,
        lastAttemptAt: null,
      }),
    ).toBe(true)

    expect(
      shouldAttemptAuthSessionRevalidation({
        hasSession: true,
        isHydrated: true,
        visibilityState: 'visible',
        trigger: 'interval',
        now: 10_000,
        lastAttemptAt: 10_000 - AUTH_SESSION_REVALIDATION_THROTTLE_MS,
      }),
    ).toBe(true)
  })

  it('throttles repeated revalidation attempts that happen too close together', () => {
    expect(
      shouldAttemptAuthSessionRevalidation({
        hasSession: true,
        isHydrated: true,
        visibilityState: 'visible',
        trigger: 'focus',
        now: 10_000,
        lastAttemptAt: 10_000 - AUTH_SESSION_REVALIDATION_THROTTLE_MS + 1,
      }),
    ).toBe(false)
  })
})
