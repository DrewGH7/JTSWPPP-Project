import { NextRequest } from 'next/server';
import {
  appendAccessibleSiteConstraint,
  getAuthenticatedActor,
  requireActorPermission,
  requireActorSiteAccess,
} from '@/lib/auth/resource-access';
import {
  buildDefaultCredentialAlias,
  normalizeCredentialAlias,
  normalizeCredentialInput,
  upsertStoredCameraCredentials,
} from '@/lib/camera-credentials';
import { isMediaRelayConfiguredForCamera } from '@/lib/media-relay';
import { normalizeCameraLinkValue } from '@/lib/camera-stream-url';
import { query, withDbTransaction } from '@/lib/db';
import { ok, created, badRequest, serverError } from '@/lib/api';
import { requireAuth } from '@/lib/require-auth';
import { syncSiteCameraAssignments } from '@/lib/site-camera-sync';
import type { Camera, CreateCamera, SessionPayload } from '@/lib/types';

function normalizeNullableText(value: unknown): string | null {
  const normalized = value?.toString().trim() ?? '';
  return normalized || null;
}

function normalizeOptionalInteger(value: unknown, fieldName: string): number | null {
  if (value === undefined || value === null || value === '') {
    return null;
  }

  const normalized = Number.parseInt(value.toString(), 10);
  if (!Number.isFinite(normalized)) {
    throw new Error(`${fieldName} must be a valid integer.`);
  }

  return normalized;
}

function normalizeOptionalBoolean(value: unknown, fallback: boolean): boolean {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  if (typeof value === 'boolean') {
    return value;
  }

  const normalized = value.toString().trim().toLowerCase();
  if (normalized === 'true') {
    return true;
  }
  if (normalized === 'false') {
    return false;
  }

  return fallback;
}

function withLiveRelayEnabled(camera: Camera): Camera {
  return {
    ...camera,
    live_relay_enabled: isMediaRelayConfiguredForCamera(camera.id),
  };
}

// GET /api/cameras?site_id=...
export const GET = requireAuth(async (session: SessionPayload, req: NextRequest) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'view_cameras');
    if (permissionError) {
      return permissionError;
    }

    const { searchParams } = new URL(req.url);
    const siteId = searchParams.get('site_id');
    const conditions: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    if (siteId) {
      const accessError = requireActorSiteAccess(actor, siteId);
      if (accessError) {
        return accessError;
      }

      conditions.push(`site_id = $${idx++}`);
      values.push(siteId);
    }

    idx = appendAccessibleSiteConstraint(actor, 'site_id', conditions, values, idx);

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await query<Camera>(
      `SELECT * FROM cameras ${where} ORDER BY name`,
      values,
    );

    return ok(rows.map(withLiveRelayEnabled));
  } catch (err) {
    return serverError(err);
  }
});

// POST /api/cameras
export const POST = requireAuth(async (session: SessionPayload, req: NextRequest) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'manage_cameras');
    if (permissionError) {
      return permissionError;
    }

    const body: CreateCamera = await req.json();

    if (!body.site_id) return badRequest('site_id is required');
    if (!body.name?.trim()) return badRequest('name is required');

    const accessError = requireActorSiteAccess(actor, body.site_id);
    if (accessError) {
      return accessError;
    }

    let networkPort: number | null;
    let logicalChannel: number | null;
    const requestedCredentialAlias = normalizeCredentialAlias(body.credential_secret_ref);
    const credentialUsername = normalizeCredentialInput(body.credential_username);
    const credentialPassword = normalizeCredentialInput(body.credential_password);
    try {
      networkPort = normalizeOptionalInteger(body.network_port, 'network_port');
      logicalChannel = normalizeOptionalInteger(body.logical_channel, 'logical_channel');
    } catch (error) {
      return badRequest(
        error instanceof Error ? error.message : 'Invalid camera network settings.',
      );
    }

    if ((credentialUsername && !credentialPassword) || (!credentialUsername && credentialPassword)) {
      return badRequest('Camera username and password must both be provided together.');
    }

    const row = await withDbTransaction(async (client) => {
      const insertResult = await client.query<Camera>(
        `INSERT INTO cameras (
           site_id, name, location, status, thumbnail_url,
           last_active, compliance_status, "CameraLink",
           provider_type, network_host, network_port, logical_channel,
           snapshot_method, stream_protocol, supports_snapshot, supports_ptz,
           credential_secret_ref
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
         RETURNING *`,
        [
          body.site_id,
          body.name.trim(),
          normalizeNullableText(body.location),
          body.status ?? 'online',
          normalizeNullableText(body.thumbnail_url),
          normalizeNullableText(body.last_active),
          body.compliance_status ?? 'compliant',
          normalizeCameraLinkValue(body.CameraLink),
          body.provider_type ?? 'reolink',
          normalizeNullableText(body.network_host),
          networkPort,
          logicalChannel,
          body.snapshot_method ?? 'cgi',
          body.stream_protocol ?? null,
          normalizeOptionalBoolean(body.supports_snapshot, true),
          normalizeOptionalBoolean(body.supports_ptz, false),
          requestedCredentialAlias,
        ],
      );

      let createdCamera = insertResult.rows[0];
      if (!createdCamera) {
        throw new Error('Camera insert returned no row.');
      }

      if (credentialUsername && credentialPassword) {
        const resolvedCredentialAlias =
          requestedCredentialAlias ?? buildDefaultCredentialAlias(createdCamera.id);

        if (createdCamera.credential_secret_ref !== resolvedCredentialAlias) {
          const aliasUpdateResult = await client.query<Camera>(
            `UPDATE cameras
             SET credential_secret_ref = $1,
                 updated_at = now()
             WHERE id = $2
             RETURNING *`,
            [resolvedCredentialAlias, createdCamera.id],
          );
          createdCamera = aliasUpdateResult.rows[0] ?? createdCamera;
        }

        await upsertStoredCameraCredentials(client, {
          cameraId: createdCamera.id,
          credentialAlias: resolvedCredentialAlias,
          username: credentialUsername,
          password: credentialPassword,
          actorUserId: actor?.userId ?? session.userId,
        });
      }

      await syncSiteCameraAssignments(client, [createdCamera.site_id]);
      return createdCamera;
    });

    return created(withLiveRelayEnabled(row));
  } catch (err) {
    return serverError(err);
  }
});
