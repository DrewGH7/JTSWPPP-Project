import { NextRequest, NextResponse } from 'next/server';

import {
  getAuthenticatedActor,
  requireActorPermission,
  requireActorSiteAccess,
} from '@/lib/auth/resource-access';
import { badRequest, created, notFound, serverError, validateEnum } from '@/lib/api';
import { loadStoredCameraCredentialsForCamera } from '@/lib/camera-credentials';
import { query, queryOne, withDbTransaction } from '@/lib/db';
import { requireAuth, type RouteContext } from '@/lib/require-auth';
import type {
  Camera,
  CameraSnapshot,
  Report,
  SnapshotCaptureSource,
} from '@/lib/types';

const CAPTURE_SOURCES: SnapshotCaptureSource[] = [
  'manual',
  'scheduled',
  'report_request',
  'incident',
];

interface CaptureSnapshotRequestBody {
  report_id?: string;
  capture_source?: SnapshotCaptureSource;
}

interface CameraWorkerSnapshotResponse {
  storage_key?: string;
  storage_bucket?: string;
  mime_type?: string;
  captured_at?: string;
  width?: number | null;
  height?: number | null;
  sha256?: string | null;
  metadata?: Record<string, unknown>;
  detail?: string;
  error?: string;
}

async function updateCameraSnapshotStatus(
  cameraId: string,
  status: 'captured' | 'failed' | 'pending',
  capturedAt?: string,
) {
  await query(
    `UPDATE cameras
     SET last_snapshot_status = $1,
         last_snapshot_at = COALESCE($2, last_snapshot_at),
         updated_at = now()
     WHERE id = $3`,
    [status, capturedAt ?? null, cameraId],
  );
}

export const POST = requireAuth(async (session, req: NextRequest, { params }: RouteContext) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'view_cameras');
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

    const body = (await req.json().catch(() => ({}))) as CaptureSnapshotRequestBody;
    const captureSourceResult = validateEnum(
      body.capture_source ?? 'manual',
      CAPTURE_SOURCES,
      'capture_source',
    );
    if (captureSourceResult instanceof NextResponse) {
      return captureSourceResult;
    }

    const reportId = body.report_id?.trim() || null;
    if (reportId) {
      const report = await queryOne<Pick<Report, 'id' | 'site_id'>>(
        'SELECT id, site_id FROM reports WHERE id = $1',
        [reportId],
      );

      if (!report) {
        return notFound('Report not found');
      }

      if (report.site_id !== camera.site_id) {
        return badRequest('The selected report does not belong to this camera jobsite.');
      }
    }

    const providerType = camera.provider_type ?? 'reolink';
    if (providerType !== 'reolink') {
      return badRequest('This camera is not configured for the Reolink snapshot worker.');
    }

    const workerUrl = process.env.CAMERA_WORKER_URL?.trim();
    if (!workerUrl) {
      return NextResponse.json(
        { error: 'Camera snapshot worker is not configured yet.' },
        { status: 503 },
      );
    }

    const workerToken = process.env.CAMERA_WORKER_TOKEN?.trim();
    const defaultStorageBucket = process.env.SNAPSHOT_STORAGE_BUCKET?.trim() ?? 'snapshots';
    const storedCameraCredentials = await loadStoredCameraCredentialsForCamera(camera.id);
    const credentialReference =
      storedCameraCredentials?.alias ?? camera.credential_secret_ref ?? null;

    await updateCameraSnapshotStatus(camera.id, 'pending').catch(() => {
      // Do not block the main capture request on status bookkeeping.
    });

    const workerResponse = await fetch(
      `${workerUrl.replace(/\/$/, '')}/capture/reolink`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(workerToken ? { Authorization: `Bearer ${workerToken}` } : {}),
        },
        body: JSON.stringify({
          camera_id: camera.id,
          site_id: camera.site_id,
          report_id: reportId,
          capture_source: captureSourceResult,
          provider_type: providerType,
          network_host: camera.network_host,
          network_port: camera.network_port,
          logical_channel: camera.logical_channel,
          snapshot_method: camera.snapshot_method,
          credential_secret_ref: credentialReference,
          credential_username: storedCameraCredentials?.username ?? null,
          credential_password: storedCameraCredentials?.password ?? null,
        }),
      },
    );

    const workerBody = await workerResponse.text().catch(() => '');
    let workerPayload = {} as CameraWorkerSnapshotResponse;

    if (workerBody) {
      try {
        workerPayload = JSON.parse(workerBody) as CameraWorkerSnapshotResponse;
      } catch {
        workerPayload = {};
      }
    }

    if (!workerResponse.ok) {
      await updateCameraSnapshotStatus(camera.id, 'failed').catch(() => {
        // Preserve the worker error over bookkeeping failures.
      });

      const workerFailureMessage =
        workerPayload.error?.trim() ||
        workerPayload.detail?.trim() ||
        workerBody.trim() ||
        workerResponse.statusText.trim() ||
        'Camera snapshot worker failed to capture a snapshot.';

      return NextResponse.json(
        {
          error: workerFailureMessage,
        },
        { status: 502 },
      );
    }

    const storageKey = workerPayload.storage_key?.trim();
    if (!storageKey) {
      await updateCameraSnapshotStatus(camera.id, 'failed').catch(() => {
        // Preserve the contract error over bookkeeping failures.
      });

      return NextResponse.json(
        { error: 'Camera snapshot worker returned no storage key.' },
        { status: 502 },
      );
    }

    const capturedAt = workerPayload.captured_at ?? new Date().toISOString();
    const visibilityState = reportId ? 'report_selected' : 'transient';
    const snapshot = await withDbTransaction(async (client) => {
      const insertResult = await client.query<CameraSnapshot>(
        `INSERT INTO camera_snapshots (
           camera_id,
           site_id,
           report_id,
           storage_key,
           storage_bucket,
           mime_type,
           captured_at,
           capture_source,
           capture_status,
           visibility_state,
           width,
           height,
           sha256,
           created_by_user_id,
           metadata
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
         RETURNING *`,
        [
          camera.id,
          camera.site_id,
          reportId,
          storageKey,
          workerPayload.storage_bucket?.trim() || defaultStorageBucket,
          workerPayload.mime_type?.trim() || 'image/jpeg',
          capturedAt,
          captureSourceResult,
          'captured',
          visibilityState,
          workerPayload.width ?? null,
          workerPayload.height ?? null,
          workerPayload.sha256 ?? null,
          actor?.userId ?? session.userId,
          {
            ...(workerPayload.metadata ?? {}),
            provider_type: providerType,
          },
        ],
      );

      await client.query(
        `UPDATE cameras
         SET last_snapshot_status = 'captured',
             last_snapshot_at = $1,
             updated_at = now()
         WHERE id = $2`,
        [capturedAt, camera.id],
      );

      return insertResult.rows[0] ?? null;
    });

    if (!snapshot) {
      return serverError(new Error('Snapshot insert returned no row.'));
    }

    return created(snapshot);
  } catch (err) {
    return serverError(err);
  }
});
