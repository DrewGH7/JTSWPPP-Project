import { Suspense } from "react"

import { ForgotPasswordContent } from "./forgot-password-content"

interface ForgotPasswordPageProps {
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}

export default async function ForgotPasswordPage({
  searchParams,
}: ForgotPasswordPageProps) {
  const resolvedSearchParams = (await searchParams) ?? {}
  const emailParam = resolvedSearchParams.email
  const initialEmail = Array.isArray(emailParam)
    ? emailParam[0]?.trim() ?? ""
    : emailParam?.trim() ?? ""

  return (
    <Suspense fallback={null}>
      <ForgotPasswordContent initialEmail={initialEmail} />
    </Suspense>
  )
}
