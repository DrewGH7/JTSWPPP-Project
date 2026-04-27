import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const {
  actor,
  getAuthenticatedActor,
  queryOne,
  requireActorPermission,
  requireActorSiteAccess,
  toBuffer,
} = vi.hoisted(() => ({
  actor: {
    userId: 'admin-1',
    role: 'admin',
    companyId: 'company-1',
    assignedSiteIds: ['site-1'],
  },
  getAuthenticatedActor: vi.fn(),
  queryOne: vi.fn(),
  requireActorPermission: vi.fn(),
  requireActorSiteAccess: vi.fn(),
  toBuffer: vi.fn(),
}))

vi.mock('@/lib/auth/resource-access', () => ({
  getAuthenticatedActor,
  requireActorPermission,
  requireActorSiteAccess,
}))

vi.mock('@/lib/db', () => ({
  queryOne,
}))

vi.mock('@/lib/require-auth', () => ({
  requireAuth: (handler: (...args: unknown[]) => Promise<Response>) =>
    async (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) =>
      handler({ userId: actor.userId }, req, ctx),
}))

vi.mock('qrcode', () => ({
  default: {
    toBuffer,
  },
}))

import { GET } from '@/app/api/sites/[id]/qr-code/route'

describe('/api/sites/[id]/qr-code', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    delete process.env.RAILWAY_PUBLIC_DOMAIN
    delete process.env.APP_URL
    delete process.env.NEXT_PUBLIC_APP_URL
    getAuthenticatedActor.mockResolvedValue(actor)
    requireActorPermission.mockReturnValue(null)
    requireActorSiteAccess.mockReturnValue(null)
    toBuffer.mockResolvedValue(Buffer.from('png-binary'))
  })

  it('returns an inline PNG preview for activated jobsites by default', async () => {
    queryOne.mockResolvedValueOnce({
      id: 'site-1',
      name: 'North Yard Expansion',
      lifecycle_status: 'active',
      public_slug: 'north-yard-expansion-1234abcd',
    })

    const response = await GET(
      new NextRequest('http://localhost/api/sites/site-1/qr-code'),
      {
        params: Promise.resolve({ id: 'site-1' }),
      }
    )

    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('image/png')
    expect(response.headers.get('content-disposition')).toContain('inline;')
    expect(response.headers.get('content-disposition')).toContain(
      'north-yard-expansion-public-portal-qr.png'
    )
    expect(toBuffer).toHaveBeenCalledWith(
      'http://localhost/public/jobsites/north-yard-expansion-1234abcd',
      expect.objectContaining({
        type: 'png',
        width: 512,
      })
    )
  })

  it('returns an attachment header when the download query is requested', async () => {
    queryOne.mockResolvedValueOnce({
      id: 'site-1',
      name: 'North Yard Expansion',
      lifecycle_status: 'active',
      public_slug: 'north-yard-expansion-1234abcd',
    })

    const response = await GET(
      new NextRequest('http://localhost/api/sites/site-1/qr-code?download=1'),
      {
        params: Promise.resolve({ id: 'site-1' }),
      }
    )

    expect(response.status).toBe(200)
    expect(response.headers.get('content-disposition')).toContain('attachment;')
  })

  it('prefers the configured app url over the request origin when building the QR target', async () => {
    process.env.APP_URL = 'https://jt-swppp-production.up.railway.app'

    queryOne.mockResolvedValueOnce({
      id: 'site-1',
      name: 'North Yard Expansion',
      lifecycle_status: 'active',
      public_slug: 'north-yard-expansion-1234abcd',
    })

    const response = await GET(
      new NextRequest('http://localhost/api/sites/site-1/qr-code'),
      {
        params: Promise.resolve({ id: 'site-1' }),
      }
    )

    expect(response.status).toBe(200)
    expect(toBuffer).toHaveBeenCalledWith(
      'https://jt-swppp-production.up.railway.app/public/jobsites/north-yard-expansion-1234abcd',
      expect.objectContaining({
        type: 'png',
        width: 512,
      })
    )
  })

  it('falls back to forwarded host headers when no explicit app url is configured', async () => {
    queryOne.mockResolvedValueOnce({
      id: 'site-1',
      name: 'North Yard Expansion',
      lifecycle_status: 'active',
      public_slug: 'north-yard-expansion-1234abcd',
    })

    const request = new NextRequest('http://internal-service/api/sites/site-1/qr-code', {
      headers: {
        'x-forwarded-host': 'jt-swppp-production.up.railway.app',
        'x-forwarded-proto': 'https',
      },
    })

    const response = await GET(request, {
      params: Promise.resolve({ id: 'site-1' }),
    })

    expect(response.status).toBe(200)
    expect(toBuffer).toHaveBeenCalledWith(
      'https://jt-swppp-production.up.railway.app/public/jobsites/north-yard-expansion-1234abcd',
      expect.objectContaining({
        type: 'png',
        width: 512,
      })
    )
  })

  it('uses the Railway public domain when available', async () => {
    process.env.RAILWAY_PUBLIC_DOMAIN = 'jt-swppp-production-262b.up.railway.app'

    queryOne.mockResolvedValueOnce({
      id: 'site-1',
      name: 'North Yard Expansion',
      lifecycle_status: 'active',
      public_slug: 'north-yard-expansion-1234abcd',
    })

    const response = await GET(
      new NextRequest('http://internal-service/api/sites/site-1/qr-code'),
      {
        params: Promise.resolve({ id: 'site-1' }),
      }
    )

    expect(response.status).toBe(200)
    expect(toBuffer).toHaveBeenCalledWith(
      'https://jt-swppp-production-262b.up.railway.app/public/jobsites/north-yard-expansion-1234abcd',
      expect.objectContaining({
        type: 'png',
        width: 512,
      })
    )
  })

  it('rejects QR downloads for pending jobsites', async () => {
    queryOne.mockResolvedValueOnce({
      id: 'site-1',
      name: 'Pending Site',
      lifecycle_status: 'pending',
      public_slug: 'pending-site-1234abcd',
    })

    const response = await GET(
      new NextRequest('http://localhost/api/sites/site-1/qr-code'),
      {
        params: Promise.resolve({ id: 'site-1' }),
      }
    )

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({
      error: 'QR code download is available after activation.',
    })
    expect(toBuffer).not.toHaveBeenCalled()
  })
})
