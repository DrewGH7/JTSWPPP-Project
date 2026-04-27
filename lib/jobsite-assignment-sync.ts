export const JOBSITE_ASSIGNMENT_SYNC_EVENT = 'jt-swppp:jobsite-assignment-updated'
export const JOBSITE_ASSIGNMENT_SYNC_STORAGE_KEY = 'jt-swppp:jobsite-assignment-updated'

export interface JobsiteAssignmentSyncDetail {
  siteId: string
  at: number
}

export function publishJobsiteAssignmentUpdate(siteId: string): void {
  if (typeof window === 'undefined') {
    return
  }

  const normalizedSiteId = siteId.trim()
  if (!normalizedSiteId) {
    return
  }

  const detail: JobsiteAssignmentSyncDetail = {
    siteId: normalizedSiteId,
    at: Date.now(),
  }

  window.dispatchEvent(
    new CustomEvent<JobsiteAssignmentSyncDetail>(JOBSITE_ASSIGNMENT_SYNC_EVENT, {
      detail,
    })
  )

  try {
    window.localStorage.setItem(
      JOBSITE_ASSIGNMENT_SYNC_STORAGE_KEY,
      JSON.stringify(detail)
    )
  } catch {
    // Best-effort cross-tab sync only. Ignore storage write failures.
  }
}

export function parseJobsiteAssignmentSyncDetail(
  rawValue: string | null
): JobsiteAssignmentSyncDetail | null {
  if (!rawValue) {
    return null
  }

  try {
    const parsed = JSON.parse(rawValue) as Partial<JobsiteAssignmentSyncDetail> | null
    if (
      parsed &&
      typeof parsed.siteId === 'string' &&
      parsed.siteId.trim() &&
      typeof parsed.at === 'number'
    ) {
      return {
        siteId: parsed.siteId.trim(),
        at: parsed.at,
      }
    }
  } catch {
    // Ignore malformed storage payloads.
  }

  return null
}
