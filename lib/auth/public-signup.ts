import type { SessionUser } from "@/types"

export interface PublicSignupRequestPayload {
  first_name: string
  last_name: string
  email: string
  pass: string
  company_name: string
  company_phone?: string
  remember: boolean
}

export interface PublicSignupLoginInput {
  email: string
  password: string
  remember: boolean
}

export interface PublicSignupLoginResult {
  success: boolean
  user?: SessionUser
  error?: string
}

export type PublicSignupLoginAction = (
  input: PublicSignupLoginInput
) => Promise<PublicSignupLoginResult>

export interface PublicSignupSessionResult {
  success: boolean
  user?: SessionUser
  error?: string
}

interface SignupErrorPayload {
  error?: string
}

type SignupRequest = (
  input: RequestInfo | URL,
  init?: RequestInit
) => Promise<Response>

export async function registerPublicContractorAndStartSession({
  payload,
  login,
  signupRequest = fetch,
}: {
  payload: PublicSignupRequestPayload
  login: PublicSignupLoginAction
  signupRequest?: SignupRequest
}): Promise<PublicSignupSessionResult> {
  const response = await signupRequest("/api/auth/signup", {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  })

  const responsePayload = (await response.json().catch(() => ({}))) as SignupErrorPayload

  if (!response.ok) {
    return {
      success: false,
      error: responsePayload.error || "Unable to create account.",
    }
  }

  const loginResult = await login({
    email: payload.email.trim(),
    password: payload.pass,
    remember: payload.remember,
  })

  if (!loginResult.success || !loginResult.user) {
    return {
      success: false,
      error:
        loginResult.error ||
        "Account created, but automatic sign-in failed. Please sign in from the login page.",
    }
  }

  return {
    success: true,
    user: loginResult.user,
  }
}
