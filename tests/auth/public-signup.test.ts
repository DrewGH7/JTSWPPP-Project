import { describe, expect, it, vi } from "vitest"

import {
  registerPublicContractorAndStartSession,
  type PublicSignupLoginAction,
} from "@/lib/auth/public-signup"
import type { SessionUser } from "@/types"

const sessionUser: SessionUser = {
  id: "user-1",
  email: "new.contractor@example.com",
  name: "New Contractor",
  firstName: "New",
  lastName: "Contractor",
  role: "general_contractor",
  companyId: "company-1",
  assignedSiteIds: [],
}

describe("registerPublicContractorAndStartSession", () => {
  it("logs the new contractor in after signup succeeds", async () => {
    const signupRequest = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: { user: { id: sessionUser.id } } }), {
        status: 201,
        headers: {
          "content-type": "application/json",
        },
      })
    )
    const login = vi.fn<PublicSignupLoginAction>().mockResolvedValue({
      success: true,
      user: sessionUser,
    })

    const result = await registerPublicContractorAndStartSession({
      payload: {
        first_name: "New",
        last_name: "Contractor",
        email: " new.contractor@example.com ",
        pass: "Password123!",
        company_name: "Signup Flow Contracting",
        remember: true,
      },
      login,
      signupRequest,
    })

    expect(result).toEqual({
      success: true,
      user: sessionUser,
    })
    expect(signupRequest).toHaveBeenCalledWith(
      "/api/auth/signup",
      expect.objectContaining({
        method: "POST",
        credentials: "same-origin",
      })
    )
    expect(login).toHaveBeenCalledWith({
      email: "new.contractor@example.com",
      password: "Password123!",
      remember: true,
    })
  })

  it("surfaces signup errors without attempting login", async () => {
    const signupRequest = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: "Email is already registered" }), {
        status: 409,
        headers: {
          "content-type": "application/json",
        },
      })
    )
    const login = vi.fn<PublicSignupLoginAction>()

    const result = await registerPublicContractorAndStartSession({
      payload: {
        first_name: "New",
        last_name: "Contractor",
        email: "new.contractor@example.com",
        pass: "Password123!",
        company_name: "Signup Flow Contracting",
        remember: true,
      },
      login,
      signupRequest,
    })

    expect(result).toEqual({
      success: false,
      error: "Email is already registered",
    })
    expect(login).not.toHaveBeenCalled()
  })

  it("returns a clear error when session bootstrap fails after signup", async () => {
    const signupRequest = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: { ok: true } }), {
        status: 201,
        headers: {
          "content-type": "application/json",
        },
      })
    )
    const login = vi.fn<PublicSignupLoginAction>().mockResolvedValue({
      success: false,
      error: "Login succeeded but session is unavailable.",
    })

    const result = await registerPublicContractorAndStartSession({
      payload: {
        first_name: "New",
        last_name: "Contractor",
        email: "new.contractor@example.com",
        pass: "Password123!",
        company_name: "Signup Flow Contracting",
        remember: true,
      },
      login,
      signupRequest,
    })

    expect(result).toEqual({
      success: false,
      error: "Login succeeded but session is unavailable.",
    })
    expect(login).toHaveBeenCalledOnce()
  })
})
