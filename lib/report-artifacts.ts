import type { Report } from "@/lib/types"

export interface ReportArtifactMetadata {
  storageKey: string
  storageBucket: string
  mimeType: string
  fileName: string
  generatedAt: string
  byteSize: number
  source: "ai-worker"
}

const REPORT_ARTIFACT_METADATA_KEY = "pdfArtifact"

function normalizeMetadataObject(
  metadata: Report["metadata"] | undefined,
): Record<string, unknown> {
  return metadata && typeof metadata === "object" ? { ...metadata } : {}
}

export function getReportContentRoute(reportId: string): string {
  return `/api/reports/${reportId}/content`
}

export function getPublicReportContentRoute(reportId: string): string {
  return `/api/public/reports/${reportId}/content`
}

export function readReportArtifactMetadata(
  metadata: Report["metadata"] | undefined,
): ReportArtifactMetadata | null {
  const metadataObject = normalizeMetadataObject(metadata)
  const candidate = metadataObject[REPORT_ARTIFACT_METADATA_KEY]

  if (!candidate || typeof candidate !== "object") {
    return null
  }

  const artifact = candidate as Record<string, unknown>
  const storageKey =
    typeof artifact.storageKey === "string" ? artifact.storageKey.trim() : ""
  const storageBucket =
    typeof artifact.storageBucket === "string"
      ? artifact.storageBucket.trim()
      : ""
  const mimeType =
    typeof artifact.mimeType === "string" ? artifact.mimeType.trim() : ""
  const fileName =
    typeof artifact.fileName === "string" ? artifact.fileName.trim() : ""
  const generatedAt =
    typeof artifact.generatedAt === "string" ? artifact.generatedAt.trim() : ""
  const byteSize =
    typeof artifact.byteSize === "number" && Number.isFinite(artifact.byteSize)
      ? artifact.byteSize
      : 0

  if (!storageKey || !storageBucket || !mimeType || !fileName || !generatedAt || !byteSize) {
    return null
  }

  return {
    storageKey,
    storageBucket,
    mimeType,
    fileName,
    generatedAt,
    byteSize,
    source: "ai-worker",
  }
}

export function mergeReportArtifactMetadata(
  metadata: Report["metadata"] | undefined,
  artifact: ReportArtifactMetadata,
): Record<string, unknown> {
  return {
    ...normalizeMetadataObject(metadata),
    [REPORT_ARTIFACT_METADATA_KEY]: artifact,
  }
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "0 B"
  }

  const units = ["B", "KB", "MB", "GB"]
  let value = bytes
  let unitIndex = 0

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024
    unitIndex += 1
  }

  const precision = unitIndex === 0 ? 0 : value >= 10 ? 1 : 2
  return `${value.toFixed(precision)} ${units[unitIndex]}`
}

export function buildReportArtifactFileName(
  reportName: string,
  reportId: string,
): string {
  const normalizedBaseName = reportName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")

  const fallbackBaseName = normalizedBaseName || `report-${reportId}`
  return `${fallbackBaseName}.pdf`
}
