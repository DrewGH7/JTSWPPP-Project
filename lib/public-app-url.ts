import { NextRequest } from 'next/server'

const APP_URL_ENV_KEYS = ['APP_URL', 'NEXT_PUBLIC_APP_URL'] as const

function getEnvAppUrl(): string | null {
  const railwayPublicDomain = process.env.RAILWAY_PUBLIC_DOMAIN?.trim()
  if (railwayPublicDomain) {
    const normalizedDomain = railwayPublicDomain.replace(/^https?:\/\//, '')
    return `https://${normalizedDomain}`
  }

  for (const key of APP_URL_ENV_KEYS) {
    const value = process.env[key]?.trim()
    if (value) {
      return value
    }
  }

  return null
}

function tryParseUrl(value: string): URL | null {
  try {
    return new URL(value)
  } catch {
    return null
  }
}

function getForwardedOrigin(request: NextRequest): URL | null {
  const forwardedHost = request.headers
    .get('x-forwarded-host')
    ?.split(',')[0]
    ?.trim()

  if (!forwardedHost) {
    return null
  }

  const forwardedProto =
    request.headers
      .get('x-forwarded-proto')
      ?.split(',')[0]
      ?.trim() ||
    (forwardedHost.startsWith('localhost') || forwardedHost.startsWith('127.0.0.1')
      ? 'http'
      : 'https')

  return tryParseUrl(`${forwardedProto}://${forwardedHost}`)
}

export function getCanonicalAppOrigin(request: NextRequest): string {
  const configuredUrl = getEnvAppUrl()
  if (configuredUrl) {
    const parsedConfiguredUrl = tryParseUrl(configuredUrl)
    if (parsedConfiguredUrl) {
      return parsedConfiguredUrl.origin
    }
  }

  const forwardedOrigin = getForwardedOrigin(request)
  if (forwardedOrigin) {
    return forwardedOrigin.origin
  }

  return new URL(request.url).origin
}

export function buildPublicJobsitePortalUrl(
  request: NextRequest,
  publicSlug: string,
): string {
  return new URL(`/public/jobsites/${publicSlug.trim()}`, getCanonicalAppOrigin(request)).toString()
}
