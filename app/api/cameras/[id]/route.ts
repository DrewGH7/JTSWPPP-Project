import { NextRequest } from 'next/server';
import {
  getAuthenticatedActor,
  requireActorPermission,
  requireActorSiteAccess,
} from '@/lib/auth/resource-access';
import {
  buildDefaultCredentialAlias,
  normalizeCredentialAlias,
  normalizeCredentialInput,
  updateStoredCameraCredentialAlias,
  upsertStoredCameraCredentials,
} from '@/lib/camera-credentials';
import { isMediaRelayConfiguredForCamera } from '@/lib/media-relay';
import { normalizeCameraLinkValue } from '@/lib/camera-stream-url';
import { queryOne, withDbTransaction } from '@/lib/db';
import { badRequest, ok, notFound, serverError } from '@/lib/api';
import { requireAuth, type RouteContext } from '@/lib/require-auth';
import { syncSiteCameraAssignments } from '@/lib/site-camera-sync';
import type { Camera, UpdateCamera } from '@/lib/types';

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

function normalizeOptionalBoolean(value: unknown): boolean | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (typeof value === 'boolean') {
    return value;
  }

  const normalized = value?.toString().trim().toLowerCase();
  if (normalized === 'true') {
    return true;
  }
  if (normalized === 'false') {
    return false;
  }

  return undefined;
}

function withLiveRelayEnabled(camera: Camera): Camera {
  return {
    ...camera,
    live_relay_enabled: isMediaRelayConfiguredForCamera(camera.id),
  };
}

export const GET = requireAuth(async (session, _req: NextRequest, { params }: RouteContext) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'view_cameras');
    if (permissionError) {
      return permissionError;
    }

    const { id } = await params;
    const row = await queryOne<Camera>('SELECT * FROM cameras WHERE id = $1', [id]);
    if (!row) return notFound('Camera not found');

    const accessError = requireActorSiteAccess(actor, row.site_id);
    if (accessError) {
      return accessError;
    }

    return ok(withLiveRelayEnabled(row));
  } catch (err) {
    return serverError(err);
  }
});

export const PUT = requireAuth(async (session, req: NextRequest, { params }: RouteContext) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'manage_cameras');
    if (permissionError) {
      return permissionError;
    }

    const { id } = await params;
    const existingCamera = await queryOne<Camera>('SELECT * FROM cameras WHERE id = $1', [id]);
    if (!existingCamera) return notFound('Camera not found');

    const accessError = requireActorSiteAccess(actor, existingCamera.site_id);
    if (accessError) {
      return accessError;
    }

    const body: UpdateCamera = await req.json();
    const requestedCredentialAliasWasProvided = body.credential_secret_ref !== undefined;
    const requestedCredentialAlias = requestedCredentialAliasWasProvided
      ? normalizeCredentialAlias(body.credential_secret_ref)
      : undefined;
    const credentialUsername = normalizeCredentialInput(body.credential_username);
    const credentialPassword = normalizeCredentialInput(body.credential_password);
    const nextSiteId =
      body.site_id !== undefined ? body.site_id?.toString().trim() : existingCamera.site_id;

    let existingStoredCredential: { credential_alias: string } | null = null;
    try {
      existingStoredCredential = await queryOne<{ credential_alias: string }>(
        `SELECT credential_alias
         FROM camera_credential_secrets
         WHERE camera_id = $1`,
        [id],
      );
    } catch (error) {
      if (
        !(
          typeof error === 'object' &&
          error !== null &&
          'code' in error &&
          error.code === '42P01'
        )
      ) {
        throw error;
      }
    }

    if (body.site_id !== undefined && !nextSiteId) {
      return badRequest('site_id is required');
    }

    if (nextSiteId !== existingCamera.site_id) {
      const nextSiteAccessError = requireActorSiteAccess(actor, nextSiteId);
      if (nextSiteAccessError) {
        return nextSiteAccessError;
      }
    }

    if ((credentialUsername && !credentialPassword) || (!credentialUsername && credentialPassword)) {
      return badRequest('Camera username and password must both be provided together.');
    }

    if (
      requestedCredentialAliasWasProvided &&
      requestedCredentialAlias === null &&
      existingStoredCredential &&
      !credentialUsername &&
      !credentialPassword
    ) {
      return badRequest(
        'Stored camera credentials already exist. Keep or replace the credential alias when editing without new credentials.',
      );
    }

    const fields: string[] = [];
    const values: unknown[] = [];
    let idx = 1;
    let resolvedCredentialAlias = existingCamera.credential_secret_ref ?? null;

    const allowed: (keyof UpdateCamera)[] = [
      'site_id',
      'name', 'location', 'status', 'thumbnail_url',
      'last_active', 'compliance_status', 'CameraLink',
      'provider_type', 'network_host', 'network_port', 'logical_channel',
      'snapshot_method', 'stream_protocol', 'supports_snapshot', 'supports_ptz',
    ];

    try {
      for (const key of allowed) {
        if (body[key] !== undefined) {
          const col = key === 'CameraLink' ? '"CameraLink"' : key;
          fields.push(`${col} = $${idx++}`);
          if (key === 'CameraLink') {
            values.push(normalizeCameraLinkValue(body[key]));
          } else if (
            key === 'location' ||
            key === 'thumbnail_url' ||
            key === 'last_active' ||
            key === 'network_host'
          ) {
            values.push(normalizeNullableText(body[key]));
          } else if (key === 'network_port' || key === 'logical_channel') {
            values.push(normalizeOptionalInteger(body[key], key));
          } else if (key === 'supports_snapshot' || key === 'supports_ptz') {
            values.push(normalizeOptionalBoolean(body[key]));
          } else {
            values.push(body[key]);
          }
        }
      }
    } catch (error) {
      return badRequest(
        error instanceof Error ? error.message : 'Invalid camera configuration.',
      );
    }

    if (credentialUsername && credentialPassword) {
      resolvedCredentialAlias =
        requestedCredentialAlias ??
        existingStoredCredential?.credential_alias ??
        existingCamera.credential_secret_ref ??
        buildDefaultCredentialAlias(id);
      fields.push(`credential_secret_ref = $${idx++}`);
      values.push(resolvedCredentialAlias);
    } else if (requestedCredentialAliasWasProvided) {
      resolvedCredentialAlias = requestedCredentialAlias ?? null;
      fields.push(`credential_secret_ref = $${idx++}`);
      values.push(resolvedCredentialAlias);
    }

    if (!fields.length) {
      return ok(existingCamera);
    }

    fields.push(`updated_at = now()`);
    values.push(id);

    const row = await withDbTransaction(async (client) => {
      const updateResult = await client.query<Camera>(
        `UPDATE cameras SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`,
        values,
      );

      const updatedCamera = updateResult.rows[0] ?? null;
      if (!updatedCamera) {
        return null;
      }

      if (credentialUsername && credentialPassword && resolvedCredentialAlias) {
        await upsertStoredCameraCredentials(client, {
          cameraId: updatedCamera.id,
          credentialAlias: resolvedCredentialAlias,
          username: credentialUsername,
          password: credentialPassword,
          actorUserId: actor?.userId ?? session.userId,
        });
      } else if (
        requestedCredentialAliasWasProvided &&
        resolvedCredentialAlias &&
        existingStoredCredential &&
        resolvedCredentialAlias !== existingStoredCredential.credential_alias
      ) {
        await updateStoredCameraCredentialAlias(
          client,
          updatedCamera.id,
          resolvedCredentialAlias,
          actor?.userId ?? session.userId,
        );
      }

      if (nextSiteId !== existingCamera.site_id) {
        await syncSiteCameraAssignments(client, [existingCamera.site_id, nextSiteId]);
      }

      return updatedCamera;
    });

    if (!row) return notFound('Camera not found');
    return ok(withLiveRelayEnabled(row));
  } catch (err) {
    return serverError(err);
  }
});

export const DELETE = requireAuth(async (session, _req: NextRequest, { params }: RouteContext) => {
  try {
    const actor = await getAuthenticatedActor(session);
    const permissionError = requireActorPermission(actor, 'manage_cameras');
    if (permissionError) {
      return permissionError;
    }

    const { id } = await params;
    const existingCamera = await queryOne<Camera>('SELECT * FROM cameras WHERE id = $1', [id]);
    if (!existingCamera) return notFound('Camera not found');

    const accessError = requireActorSiteAccess(actor, existingCamera.site_id);
    if (accessError) {
      return accessError;
    }

    const rows = await withDbTransaction(async (client) => {
      const deleteResult = await client.query<Camera>(
        'DELETE FROM cameras WHERE id = $1 RETURNING id',
        [id],
      );

      if (!deleteResult.rows.length) {
        return [];
      }

      await syncSiteCameraAssignments(client, [existingCamera.site_id]);
      return deleteResult.rows;
    });

    if (!rows.length) return notFound('Camera not found');
    return ok({ deleted: true, id });
  } catch (err) {
    return serverError(err);
  }
});
