import type { Report, Site } from '@/types'

// Inspect flows should only operate on live jobsites. Pending and archived
// sites remain visible elsewhere, but they are not valid inspection targets.
export function getInspectableSites(sites: Site[]): Site[] {
  return sites.filter((site) => site.lifecycleStatus === 'active')
}

function hasInitiatedInspectionWorkflow(report: Report): boolean {
  return report.workflowStatus !== 'cancelled'
}

// Current pending-review calculation is intentionally conservative until PM
// confirms weekly recurrence rules. For now, an active assigned jobsite needs
// inspection if no non-cancelled report has been initiated for it yet.
export function getPendingInspectionSites(
  sites: Site[],
  reports: Report[],
): Site[] {
  const sitesWithInitiatedReports = new Set(
    reports
      .filter(hasInitiatedInspectionWorkflow)
      .map((report) => report.siteId),
  )

  return sites.filter((site) => !sitesWithInitiatedReports.has(site.id))
}

export function countDistinctPendingReviewSites(
  pendingInspectionSites: Site[],
  pendingReviewReports: Report[],
): number {
  return new Set([
    ...pendingInspectionSites.map((site) => site.id),
    ...pendingReviewReports.map((report) => report.siteId),
  ]).size
}

export function buildSuggestedInspectionReportName(
  siteName: string,
  referenceDate: Date = new Date(),
  siteId?: string,
): string {
  const isoDate = referenceDate.toISOString().slice(0, 10)
  const normalizedSiteToken = siteId
    ?.replace(/[^a-z0-9]/gi, '')
    .toUpperCase()
    .slice(-6)

  return normalizedSiteToken
    ? `${siteName} Inspection Report ${isoDate} ${normalizedSiteToken}`
    : `${siteName} Inspection Report ${isoDate}`
}
