import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  clearClientLogoutRequested,
  CLIENT_LOGOUT_SIGNAL_TTL_MS,
  markClientLogoutRequested,
  wasClientLogoutRequestedRecently,
} from '@/lib/auth/logout-signal'

describe('client logout signal', () => {
  beforeEach(() => {
    vi.unstubAllGlobals()

    const localStorage = (() => {
      const store = new Map<string, string>()

      return {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value)
        },
        removeItem: (key: string) => {
          store.delete(key)
        },
      }
    })()

    vi.stubGlobal('window', {
      localStorage,
    } as unknown as Window & typeof globalThis)
  })

  it('marks and clears an intentional logout signal', () => {
    markClientLogoutRequested(1_000)
    expect(wasClientLogoutRequestedRecently(1_500)).toBe(true)

    clearClientLogoutRequested()
    expect(wasClientLogoutRequestedRecently(1_500)).toBe(false)
  })

  it('expires stale logout signals automatically', () => {
    markClientLogoutRequested(1_000)

    expect(
      wasClientLogoutRequestedRecently(1_000 + CLIENT_LOGOUT_SIGNAL_TTL_MS - 1),
    ).toBe(true)
    expect(
      wasClientLogoutRequestedRecently(1_000 + CLIENT_LOGOUT_SIGNAL_TTL_MS + 1),
    ).toBe(false)
  })
})
