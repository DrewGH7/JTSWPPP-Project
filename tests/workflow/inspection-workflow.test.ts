import { describe, expect, it } from 'vitest'

import {
  buildSuggestedInspectionReportName,
  countDistinctPendingReviewSites,
  getInspectableSites,
  getPendingInspectionSites,
} from '@/lib/inspection-workflow'
import type { Report, Site } from '@/types'

function buildSite(overrides: Partial<Site>): Site {
  return {
    id: overrides.id ?? 'site-1',
    companyId: overrides.companyId ?? 'company-1',
    name: overrides.name ?? 'North Yard',
    location: overrides.location ?? '123 Test St',
    status: overrides.status ?? 'pending',
    lifecycleStatus: overrides.lifecycleStatus ?? 'pending',
    complianceScore: overrides.complianceScore ?? 0,
    cameras: overrides.cameras ?? 0,
    noiDaysRemaining: overrides.noiDaysRemaining ?? 0,
    noiTotalDays: overrides.noiTotalDays ?? 0,
    createdAt: overrides.createdAt ?? '2026-03-19T00:00:00.000Z',
    updatedAt: overrides.updatedAt ?? '2026-03-19T00:00:00.000Z',
    ...overrides,
  }
}

function buildReport(overrides: Partial<Report>): Report {
  return {
    id: overrides.id ?? 'report-1',
    siteId: overrides.siteId ?? 'site-1',
    name: overrides.name ?? 'Weekly Inspection',
    type: overrides.type ?? 'weekly',
    format: overrides.format ?? 'pdf',
    generatedAt: overrides.generatedAt ?? '2026-03-19T00:00:00.000Z',
    workflowStatus: overrides.workflowStatus ?? 'pending_review',
    ...overrides,
  }
}

describe('inspection workflow helpers', () => {
  it('limits inspectable sites to active jobsites', () => {
    const sites = [
      buildSite({ id: 'pending-site', lifecycleStatus: 'pending' }),
      buildSite({ id: 'active-site', lifecycleStatus: 'active' }),
      buildSite({ id: 'archived-site', lifecycleStatus: 'archived' }),
    ]

    expect(getInspectableSites(sites).map((site) => site.id)).toEqual(['active-site'])
  })

  it('treats active jobsites without initiated reports as pending inspections', () => {
    const sites = [
      buildSite({ id: 'site-no-report', lifecycleStatus: 'active' }),
      buildSite({ id: 'site-with-report', lifecycleStatus: 'active' }),
    ]
    const reports = [
      buildReport({ id: 'report-1', siteId: 'site-with-report', workflowStatus: 'pending_review' }),
    ]

    expect(getPendingInspectionSites(sites, reports).map((site) => site.id)).toEqual([
      'site-no-report',
    ])
  })

  it('counts distinct pending-review jobsites across no-report sites and pending reports', () => {
    const pendingSites = [
      buildSite({ id: 'site-1', lifecycleStatus: 'active' }),
      buildSite({ id: 'site-2', lifecycleStatus: 'active' }),
    ]
    const pendingReports = [
      buildReport({ id: 'report-1', siteId: 'site-2', workflowStatus: 'pending_review' }),
      buildReport({ id: 'report-2', siteId: 'site-3', workflowStatus: 'pending_review' }),
    ]

    expect(countDistinctPendingReviewSites(pendingSites, pendingReports)).toBe(3)
  })

  it('builds a stable suggested report name from the site name and date', () => {
    expect(
      buildSuggestedInspectionReportName(
        'North Yard',
        new Date('2026-03-19T18:00:00.000Z'),
      ),
    ).toBe('North Yard Inspection Report 2026-03-19')
  })

  it('adds a short searchable site token when a site id is available', () => {
    expect(
      buildSuggestedInspectionReportName(
        'North Yard',
        new Date('2026-03-19T18:00:00.000Z'),
        '72314819-6345-41e1-8c5a-5f867fc0f1bd',
      ),
    ).toBe('North Yard Inspection Report 2026-03-19 C0F1BD')
  })
})
