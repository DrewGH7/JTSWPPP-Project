import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'crypto';
import type { PoolClient } from 'pg';

import { queryOne } from '@/lib/db';

const CAMERA_SECRET_CIPHER_VERSION = 'v1';
const CAMERA_SECRET_ALIAS_PREFIX = 'camera';

interface CameraCredentialSecretRow {
  camera_id: string;
  credential_alias: string;
  encrypted_username: string;
  encrypted_password: string;
}

export interface StoredCameraCredentials {
  cameraId: string;
  alias: string;
  username: string;
  password: string;
}

export function normalizeCredentialAlias(value: unknown): string | null {
  const normalized = value?.toString().trim() ?? '';
  return normalized || null;
}

export function normalizeCredentialInput(value: unknown): string | null {
  const normalized = value?.toString().trim() ?? '';
  return normalized || null;
}

export function buildDefaultCredentialAlias(cameraId: string): string {
  return `${CAMERA_SECRET_ALIAS_PREFIX}:${cameraId}`;
}

function getCameraSecretEncryptionKey(): string {
  const encryptionKey = process.env.CAMERA_SECRET_ENCRYPTION_KEY?.trim();
  if (!encryptionKey) {
    throw new Error(
      'CAMERA_SECRET_ENCRYPTION_KEY must be configured before storing or resolving camera credentials.',
    );
  }

  return encryptionKey;
}

function encryptCredentialValue(value: string): string {
  const encryptionKey = getCameraSecretEncryptionKey();
  const saltValue = randomBytes(16).toString('base64');
  const iv = Uint8Array.from(randomBytes(12));
  const key = Uint8Array.from(scryptSync(encryptionKey, saltValue, 32));
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = `${cipher.update(value, 'utf8', 'base64')}${cipher.final('base64')}`;
  const authTag = cipher.getAuthTag();

  return [
    CAMERA_SECRET_CIPHER_VERSION,
    saltValue,
    Buffer.from(iv).toString('base64'),
    authTag.toString('base64'),
    ciphertext,
  ].join(':');
}

function decryptCredentialValue(value: string): string {
  const [version, saltValue, ivValue, authTagValue, ciphertextValue] = value.split(':');
  if (
    version !== CAMERA_SECRET_CIPHER_VERSION ||
    !saltValue ||
    !ivValue ||
    !authTagValue ||
    !ciphertextValue
  ) {
    throw new Error('Stored camera credential payload is malformed.');
  }

  const encryptionKey = getCameraSecretEncryptionKey();
  const iv = Uint8Array.from(Buffer.from(ivValue, 'base64'));
  const authTag = Uint8Array.from(Buffer.from(authTagValue, 'base64'));
  const key = Uint8Array.from(scryptSync(encryptionKey, saltValue, 32));
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);

  return `${decipher.update(ciphertextValue, 'base64', 'utf8')}${decipher.final('utf8')}`;
}

export async function loadStoredCameraCredentialsForCamera(
  cameraId: string | null | undefined,
): Promise<StoredCameraCredentials | null> {
  const normalizedCameraId = cameraId?.trim() ?? '';
  if (!normalizedCameraId) {
    return null;
  }

  let row: CameraCredentialSecretRow | null;
  try {
    row = await queryOne<CameraCredentialSecretRow>(
      `SELECT camera_id, credential_alias, encrypted_username, encrypted_password
       FROM camera_credential_secrets
       WHERE camera_id = $1`,
      [normalizedCameraId],
    );
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === '42P01'
    ) {
      return null;
    }
    throw error;
  }

  if (!row) {
    return null;
  }

  return {
    cameraId: row.camera_id,
    alias: row.credential_alias,
    username: decryptCredentialValue(row.encrypted_username),
    password: decryptCredentialValue(row.encrypted_password),
  };
}

export async function upsertStoredCameraCredentials(
  client: PoolClient,
  {
    cameraId,
    credentialAlias,
    username,
    password,
    actorUserId,
  }: {
    cameraId: string;
    credentialAlias: string;
    username: string;
    password: string;
    actorUserId?: string | null;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO camera_credential_secrets (
       camera_id,
       credential_alias,
       encrypted_username,
       encrypted_password,
       created_by_user_id,
       updated_by_user_id
     )
     VALUES ($1,$2,$3,$4,$5,$5)
     ON CONFLICT (camera_id)
     DO UPDATE SET
       credential_alias = EXCLUDED.credential_alias,
       encrypted_username = EXCLUDED.encrypted_username,
       encrypted_password = EXCLUDED.encrypted_password,
       updated_by_user_id = EXCLUDED.updated_by_user_id,
       updated_at = now()`,
    [
      cameraId,
      credentialAlias,
      encryptCredentialValue(username),
      encryptCredentialValue(password),
      actorUserId ?? null,
    ],
  );
}

export async function updateStoredCameraCredentialAlias(
  client: PoolClient,
  cameraId: string,
  credentialAlias: string,
  actorUserId?: string | null,
): Promise<void> {
  await client.query(
    `UPDATE camera_credential_secrets
     SET credential_alias = $1,
         updated_by_user_id = $2,
         updated_at = now()
     WHERE camera_id = $3`,
    [credentialAlias, actorUserId ?? null, cameraId],
  );
}

export async function deleteStoredCameraCredentials(
  client: PoolClient,
  cameraId: string,
): Promise<void> {
  await client.query('DELETE FROM camera_credential_secrets WHERE camera_id = $1', [cameraId]);
}
