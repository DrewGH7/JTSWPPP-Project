import { NextRequest, NextResponse } from "next/server"

import { notFound, serverError } from "@/lib/api"
import { createLiveStreamCookie, signLiveStreamToken } from "@/lib/auth"
import {
  getAuthenticatedActor,
  requireActorPermission,
  requireActorSiteAccess,
} from "@/lib/auth/resource-access"
import { queryOne } from "@/lib/db"
import { requireAuth, type RouteContext } from "@/lib/require-auth"
import type { Camera } from "@/lib/types"

export const POST = requireAuth<{ id: string }>(
  async (session, _req: NextRequest, { params }: RouteContext<{ id: string }>) => {
    try {
      const actor = await getAuthenticatedActor(session)
      const permissionError = requireActorPermission(actor, "view_cameras")
      if (permissionError) {
        return permissionError
      }

      const { id } = await params
      const camera = await queryOne<Camera>("SELECT * FROM cameras WHERE id = $1", [id])
      if (!camera) {
        return notFound("Camera not found")
      }

      const siteAccessError = requireActorSiteAccess(actor, camera.site_id)
      if (siteAccessError) {
        return siteAccessError
      }

      const token = await signLiveStreamToken({
        userId: session.userId,
        siteId: camera.site_id,
        cameraId: camera.id,
        sid: session.sid,
      })

      const response = NextResponse.json({ data: { success: true } })
      response.cookies.set(createLiveStreamCookie(token))
      return response
    } catch (err) {
      return serverError(err)
    }
  },
)
