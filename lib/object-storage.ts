import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3"

interface UploadObjectInput {
  key: string
  payload: Uint8Array
  contentType: string
  metadata?: Record<string, string>
  bucket?: string
}

interface DownloadObjectInput {
  key: string
  bucket?: string
}

interface DeleteObjectInput {
  key: string
  bucket?: string
}

export interface StoredObject {
  bucket: string
  key: string
  payload: Uint8Array
  contentType: string
}

let storageClient: S3Client | null = null

function getStorageBucket(): string {
  const bucket =
    process.env.REPORT_STORAGE_BUCKET?.trim() ||
    process.env.SNAPSHOT_STORAGE_BUCKET?.trim()
  if (!bucket) {
    throw new Error(
      "REPORT_STORAGE_BUCKET or SNAPSHOT_STORAGE_BUCKET must be configured.",
    )
  }

  return bucket
}

function getStorageClient(): S3Client {
  if (storageClient) {
    return storageClient
  }

  const region =
    process.env.REPORT_AWS_REGION?.trim() ||
    process.env.AWS_REGION?.trim() ||
    "us-east-1"
  const endpoint =
    process.env.REPORT_S3_ENDPOINT_URL?.trim() ||
    process.env.S3_ENDPOINT_URL?.trim()
  const accessKeyId =
    process.env.REPORT_AWS_ACCESS_KEY_ID?.trim() ||
    process.env.AWS_ACCESS_KEY_ID?.trim()
  const secretAccessKey =
    process.env.REPORT_AWS_SECRET_ACCESS_KEY?.trim() ||
    process.env.AWS_SECRET_ACCESS_KEY?.trim()

  if (!accessKeyId || !secretAccessKey) {
    throw new Error(
      "REPORT_AWS_ACCESS_KEY_ID / REPORT_AWS_SECRET_ACCESS_KEY or AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY must be configured for artifact storage.",
    )
  }

  storageClient = new S3Client({
    region,
    endpoint: endpoint || undefined,
    forcePathStyle:
      (process.env.REPORT_S3_FORCE_PATH_STYLE?.trim() ||
        process.env.S3_FORCE_PATH_STYLE?.trim()) === "true",
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  })

  return storageClient
}

export async function uploadObject({
  key,
  payload,
  contentType,
  metadata,
  bucket,
}: UploadObjectInput): Promise<{ bucket: string; key: string }> {
  const targetBucket = bucket || getStorageBucket()
  const client = getStorageClient()

  await client.send(
    new PutObjectCommand({
      Bucket: targetBucket,
      Key: key,
      Body: payload,
      ContentType: contentType,
      Metadata: metadata,
    }),
  )

  return {
    bucket: targetBucket,
    key,
  }
}

export async function downloadObject({
  key,
  bucket,
}: DownloadObjectInput): Promise<StoredObject> {
  const targetBucket = bucket || getStorageBucket()
  const client = getStorageClient()
  const response = await client.send(
    new GetObjectCommand({
      Bucket: targetBucket,
      Key: key,
    }),
  )

  if (!response.Body) {
    throw new Error("Artifact storage response did not include an object body.")
  }

  const payload = new Uint8Array(await response.Body.transformToByteArray())

  return {
    bucket: targetBucket,
    key,
    payload,
    contentType:
      response.ContentType?.trim() || "application/octet-stream",
  }
}

export async function deleteObject({
  key,
  bucket,
}: DeleteObjectInput): Promise<{ bucket: string; key: string }> {
  const targetBucket = bucket || getStorageBucket()
  const client = getStorageClient()

  await client.send(
    new DeleteObjectCommand({
      Bucket: targetBucket,
      Key: key,
    }),
  )

  return {
    bucket: targetBucket,
    key,
  }
}
