import { describe, expect, it } from 'vitest'

import {
  isPublicAuthRoute,
  shouldAllowRefreshDuringSessionHydration,
} from '@/lib/auth/session-hydration'

describe('session hydration route policy', () => {
  it('recognizes public auth routes', () => {
    expect(isPublicAuthRoute('/login')).toBe(true)
    expect(isPublicAuthRoute('/signup')).toBe(true)
    expect(isPublicAuthRoute('/forgot-password')).toBe(true)
    expect(isPublicAuthRoute('/dashboard')).toBe(false)
  })

  it('skips refresh on cold public auth route visits', () => {
    expect(
      shouldAllowRefreshDuringSessionHydration({
        pathname: '/login',
        hasStoredSession: false,
      })
    ).toBe(false)
  })

  it('allows refresh on protected routes even without a stored session', () => {
    expect(
      shouldAllowRefreshDuringSessionHydration({
        pathname: '/dashboard',
        hasStoredSession: false,
      })
    ).toBe(true)
  })

  it('allows refresh whenever a stored session exists', () => {
    expect(
      shouldAllowRefreshDuringSessionHydration({
        pathname: '/login',
        hasStoredSession: true,
      })
    ).toBe(true)
  })
})
