import { fetchWithSessionRefresh } from '@/lib/auth/client-session-refresh'

interface ApiErrorPayload {
  error?: string
}

function getApiErrorMessage(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") {
    return null
  }

  return (payload as ApiErrorPayload).error ?? null
}

export async function fetchClientApi<T>(
  endpoint: string,
  options?: RequestInit
): Promise<T> {
  const response = await fetchWithSessionRefresh(endpoint, {
    ...options,
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      ...options?.headers,
    },
  })

  const payload = await response.json().catch(() => ({}))

  if (!response.ok) {
    throw new Error(getApiErrorMessage(payload) || "Unable to complete request.")
  }

  if (!payload || typeof payload !== "object" || !("data" in payload)) {
    throw new Error("Malformed API response.")
  }

  return (payload as { data: T }).data
}
