import { NextRequest, NextResponse } from 'next/server'
import QRCode from 'qrcode'

import {
  getAuthenticatedActor,
  requireActorPermission,
  requireActorSiteAccess,
} from '@/lib/auth/resource-access'
import { badRequest, forbidden, notFound, serverError } from '@/lib/api'
import { queryOne } from '@/lib/db'
import { buildPublicJobsitePortalUrl } from '@/lib/public-app-url'
import { requireAuth, type RouteContext } from '@/lib/require-auth'

interface SiteQrRow {
  id: string
  name: string
  lifecycle_status: 'pending' | 'active' | 'archived' | null
  public_slug: string | null
}

function buildDownloadFileName(siteName: string): string {
  const normalizedBase =
    siteName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'jobsite'

  return `${normalizedBase}-public-portal-qr.png`
}

// GET /api/sites/[id]/qr-code
export const GET = requireAuth(async (session, req: NextRequest, { params }: RouteContext) => {
  try {
    const actor = await getAuthenticatedActor(session)
    if (!actor) {
      return forbidden('Forbidden')
    }

    const permissionError = requireActorPermission(actor, 'view_assigned_job_sites')
    if (permissionError) {
      return permissionError
    }

    const { id } = await params
    const site = await queryOne<SiteQrRow>(
      `SELECT id, name, lifecycle_status, public_slug
       FROM sites
       WHERE id = $1`,
      [id]
    )

    if (!site) {
      return notFound('Site not found')
    }

    const accessError = requireActorSiteAccess(actor, site.id)
    if (accessError) {
      return accessError
    }

    if (site.lifecycle_status === 'pending') {
      return badRequest('QR code download is available after activation.')
    }

    if (!site.public_slug?.trim()) {
      return badRequest('Public report portal is not configured for this jobsite.')
    }

    const requestUrl = new URL(req.url)
    const publicPortalUrl = buildPublicJobsitePortalUrl(req, site.public_slug)
    const shouldDownload = requestUrl.searchParams.get('download') === '1'
    const imageBuffer = await QRCode.toBuffer(publicPortalUrl, {
      type: 'png',
      width: 512,
      margin: 2,
      color: {
        dark: '#111827',
        light: '#ffffff',
      },
    })

    return new NextResponse(new Uint8Array(imageBuffer), {
      headers: {
        'Content-Type': 'image/png',
        'Content-Disposition': `${shouldDownload ? 'attachment' : 'inline'}; filename="${buildDownloadFileName(site.name)}"`,
        'Cache-Control': 'private, no-store',
      },
    })
  } catch (err) {
    return serverError(err)
  }
})
