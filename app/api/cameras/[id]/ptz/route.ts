import { NextRequest, NextResponse } from 'next/server';

import {
  getAuthenticatedActor,
  requireActorPermission,
  requireActorSiteAccess,
} from '@/lib/auth/resource-access';
import { badRequest, notFound, ok, serverError, validateEnum } from '@/lib/api';
import { loadStoredCameraCredentialsForCamera } from '@/lib/camera-credentials';
import { CAMERA_PTZ_ACTIONS, type CameraPtzAction } from '@/lib/camera-ptz';
import { queryOne } from '@/lib/db';
import { requireAuth, type RouteContext } from '@/lib/require-auth';
import type { Camera } from '@/lib/types';

interface ControlPtzRequestBody {
  action?: CameraPtzAction;
}

interface CameraWorkerPtzResponse {
  action?: string;
  applied_at?: string;
  metadata?: Record<string, unknown>;
  detail?: string;
  error?: string;
}

export const POST = requireAuth(async (session, req: NextRequest, { params }: RouteContext) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'manage_cameras');
    if (permissionError) {
      return permissionError;
    }

    const { id } = await params;
    const camera = await queryOne<Camera>('SELECT * FROM cameras WHERE id = $1', [id]);
    if (!camera) {
      return notFound('Camera not found');
    }

    const siteAccessError = requireActorSiteAccess(actor, camera.site_id);
    if (siteAccessError) {
      return siteAccessError;
    }

    if (!camera.supports_ptz) {
      return badRequest('This camera is not configured for PTZ control.');
    }

    const body = (await req.json().catch(() => ({}))) as ControlPtzRequestBody;
    const actionResult = validateEnum(body.action, CAMERA_PTZ_ACTIONS, 'action');
    if (actionResult instanceof NextResponse) {
      return actionResult;
    }

    const providerType = camera.provider_type ?? 'reolink';
    if (providerType !== 'reolink') {
      return badRequest('This camera is not configured for the Reolink PTZ worker.');
    }

    const workerUrl = process.env.CAMERA_WORKER_URL?.trim();
    if (!workerUrl) {
      return NextResponse.json(
        { error: 'Camera worker PTZ is not configured yet.' },
        { status: 503 },
      );
    }

    const workerToken = process.env.CAMERA_WORKER_TOKEN?.trim();
    const storedCameraCredentials = await loadStoredCameraCredentialsForCamera(camera.id);
    const credentialReference =
      storedCameraCredentials?.alias ?? camera.credential_secret_ref ?? null;

    const workerResponse = await fetch(
      `${workerUrl.replace(/\/$/, '')}/ptz/reolink`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(workerToken ? { Authorization: `Bearer ${workerToken}` } : {}),
        },
        body: JSON.stringify({
          camera_id: camera.id,
          site_id: camera.site_id,
          provider_type: providerType,
          network_host: camera.network_host,
          network_port: camera.network_port,
          logical_channel: camera.logical_channel,
          credential_secret_ref: credentialReference,
          credential_username: storedCameraCredentials?.username ?? null,
          credential_password: storedCameraCredentials?.password ?? null,
          action: actionResult,
        }),
      },
    );

    const workerPayload = (await workerResponse
      .json()
      .catch(() => ({}))) as CameraWorkerPtzResponse;

    if (!workerResponse.ok) {
      return NextResponse.json(
        {
          error:
            workerPayload.error ||
            workerPayload.detail ||
            'Camera PTZ worker failed to apply the requested action.',
        },
        { status: 502 },
      );
    }

    return ok({
      action: workerPayload.action ?? actionResult,
      applied_at: workerPayload.applied_at ?? new Date().toISOString(),
      metadata: workerPayload.metadata ?? {},
    });
  } catch (err) {
    return serverError(err);
  }
});
