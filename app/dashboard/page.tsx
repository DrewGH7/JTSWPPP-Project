"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  FileText,
  FolderClock,
  MapPin,
  ShieldCheck,
} from "lucide-react"

import { useAuth } from "@/components/auth/auth-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { apiClient } from "@/lib/api/client"
import { filterReportsForUser, filterSitesForUser } from "@/lib/auth/access"
import { hasPermission } from "@/lib/auth/permissions"
import {
  countDistinctPendingReviewSites,
  getPendingInspectionSites,
} from "@/lib/inspection-workflow"
import type { Report, Site } from "@/types"

function formatDate(value?: string): string {
  if (!value) {
    return "N/A"
  }

  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    return value
  }

  return parsed.toLocaleString()
}

function getLifecycleBadgeClass(site: Site): string {
  if (site.lifecycleStatus === "pending") {
    return "bg-warning/10 text-warning"
  }

  if (site.needsReview) {
    return "bg-accent/10 text-accent"
  }

  return "bg-success/10 text-success"
}

function getLifecycleLabel(site: Site): string {
  if (site.lifecycleStatus === "pending") {
    return "Pending approval"
  }

  if (site.needsReview) {
    return "Needs review"
  }

  return "Active"
}

function getReportStatusLabel(report: Report): string {
  if (report.workflowStatus === "pending_review") {
    return "Pending review"
  }

  if (report.workflowStatus === "reviewed") {
    return "Reviewed"
  }

  if (report.workflowStatus === "finalized") {
    return report.isPublished ? "Published" : "Finalized"
  }

  if (report.workflowStatus === "cancelled") {
    return "Cancelled"
  }

  return "Draft"
}

function getReportStatusClass(report: Report): string {
  if (report.workflowStatus === "pending_review") {
    return "bg-warning/10 text-warning"
  }

  if (report.workflowStatus === "reviewed") {
    return "bg-accent/10 text-accent"
  }

  if (report.workflowStatus === "finalized") {
    return "bg-success/10 text-success"
  }

  if (report.workflowStatus === "cancelled") {
    return "bg-destructive/10 text-destructive"
  }

  return "bg-muted text-muted-foreground"
}

export default function DashboardPage() {
  const { user } = useAuth()
  const [isLoading, setIsLoading] = useState(true)
  const [sites, setSites] = useState<Site[]>([])
  const [reports, setReports] = useState<Report[]>([])
  const [errorMessage, setErrorMessage] = useState("")
  const [showPendingInspections, setShowPendingInspections] = useState(true)
  const [showApprovalQueue, setShowApprovalQueue] = useState(true)
  const [showRecentFinalizedReports, setShowRecentFinalizedReports] = useState(true)

  const canReviewPendingJobsites = Boolean(
    user && hasPermission(user.role, "view_pending_job_sites")
  )
  const canInspect = Boolean(user && hasPermission(user.role, "initiate_inspections"))

  useEffect(() => {
    let isMounted = true

    const loadDashboardData = async () => {
      if (!user) {
        if (isMounted) {
          setIsLoading(false)
        }
        return
      }

      try {
        const [allSites, allReports] = await Promise.all([
          apiClient.sites.getAll(),
          apiClient.reports.getAll(),
        ])

        if (!isMounted) {
          return
        }

        setSites(filterSitesForUser(allSites, user))
        setReports(filterReportsForUser(allReports, user))
      } catch (error) {
        if (isMounted) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "Unable to load dashboard data."
          )
        }
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }

    void loadDashboardData()

    return () => {
      isMounted = false
    }
  }, [user])

  const siteById = useMemo(
    () => new Map(sites.map((site) => [site.id, site])),
    [sites]
  )

  const activeSites = useMemo(
    () => sites.filter((site) => site.lifecycleStatus === "active"),
    [sites]
  )

  const pendingInspectionReports = useMemo(
    () =>
      reports.filter((report) => report.workflowStatus === "pending_review"),
    [reports]
  )

  const pendingInspectionSites = useMemo(
    () => getPendingInspectionSites(activeSites, reports),
    [activeSites, reports]
  )

  const pendingInspectionCount = useMemo(
    () => countDistinctPendingReviewSites(pendingInspectionSites, pendingInspectionReports),
    [pendingInspectionReports, pendingInspectionSites]
  )

  const finalizedReports = useMemo(
    () =>
      reports.filter(
        (report) =>
          report.workflowStatus === "finalized" || Boolean(report.finalizedAt)
      ),
    [reports]
  )

  const approvalQueue = useMemo(
    () =>
      sites.filter(
        (site) => site.lifecycleStatus === "pending" || Boolean(site.needsReview)
      ),
    [sites]
  )

  const approvalQueueTitle = canReviewPendingJobsites
    ? "Approval Queue"
    : "Pending Jobsites"

  const approvalQueueDescription = canReviewPendingJobsites
    ? "Pending jobsites and contractor edits that need admin review."
    : "Jobsites assigned to you that are still pending approval or flagged for review."

  const recentPendingInspections = useMemo(
    () =>
      [...pendingInspectionReports].sort((a, b) => {
        const left = a.submittedAt ?? a.generatedAt
        const right = b.submittedAt ?? b.generatedAt
        return new Date(right).getTime() - new Date(left).getTime()
      }),
    [pendingInspectionReports]
  )

  const recentFinalizedReports = useMemo(
    () =>
      [...finalizedReports].sort((a, b) => {
        const left = a.finalizedAt ?? a.generatedAt
        const right = b.finalizedAt ?? b.generatedAt
        return new Date(right).getTime() - new Date(left).getTime()
      }),
    [finalizedReports]
  )

  const sectionActionButtonClass = "w-full gap-2 sm:w-auto sm:min-w-[11rem] sm:justify-center"
  const sectionToggleHeaderClass =
    "-mx-2 flex flex-1 items-start justify-between gap-3 rounded-md px-2 py-1 text-left transition-colors hover:bg-muted/50"

  if (isLoading) {
    return (
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-foreground">Dashboard</h1>
        <p className="text-muted-foreground">Loading workflow summary...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <div>
          <h1 className="text-2xl font-bold text-foreground">Dashboard</h1>
          <p className="text-muted-foreground">
            Track pending inspections, active jobsites, and finalized report output.
          </p>
        </div>
      </div>

      {errorMessage && (
        <p className="rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {errorMessage}
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent className="flex items-center gap-3 p-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
              <MapPin className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">{activeSites.length}</p>
              <p className="text-sm text-muted-foreground">Active Jobsites</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-warning/10">
              <ClipboardList className="h-5 w-5 text-warning" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">
                {pendingInspectionCount}
              </p>
              <p className="text-sm text-muted-foreground">Pending Inspections</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-success/10">
              <FileText className="h-5 w-5 text-success" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">
                {finalizedReports.length}
              </p>
              <p className="text-sm text-muted-foreground">Finalized Reports</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-accent/10">
              <FolderClock className="h-5 w-5 text-accent" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">
                {approvalQueue.length}
              </p>
              <p className="text-sm text-muted-foreground">
                {canReviewPendingJobsites ? "Approval Queue" : "Pending Jobsites"}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.3fr,0.9fr]">
        <Card>
          <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              className={sectionToggleHeaderClass}
              aria-label={`${showPendingInspections ? "Collapse" : "Expand"} Pending Inspections`}
              aria-expanded={showPendingInspections}
              onClick={() => setShowPendingInspections((current) => !current)}
            >
              <div>
                <CardTitle>Pending Inspections</CardTitle>
                <p className="text-sm text-muted-foreground">
                  Jobsites assigned to you that still need an inspection initiated or reviewed.
                </p>
              </div>
              {showPendingInspections ? (
                <ChevronUp className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              ) : (
                <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              )}
            </button>
            {canInspect && (
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
                <Button asChild variant="outline" size="sm" className={sectionActionButtonClass}>
                  <Link href="/dashboard/inspect">Inspect Queue</Link>
                </Button>
              </div>
            )}
          </CardHeader>
          {showPendingInspections ? (
          <CardContent className="space-y-3">
            {pendingInspectionSites.length === 0 && recentPendingInspections.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No inspections are currently pending on your accessible jobsites.
              </p>
            ) : (
              <>
                {pendingInspectionSites.slice(0, 3).map((site) => (
                  <div
                    key={site.id}
                    className="flex flex-col gap-3 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium text-foreground">{site.name}</p>
                        <Badge className="bg-warning/10 text-warning">
                          Inspection pending
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {site.location || "Location pending"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        No inspection report has been initiated for this active jobsite yet.
                      </p>
                    </div>
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/dashboard/jobsites/${site.id}`}>Open Jobsite</Link>
                    </Button>
                  </div>
                ))}

                {recentPendingInspections.slice(0, 6).map((report) => {
                  const site = siteById.get(report.siteId)

                  return (
                    <div
                      key={report.id}
                      className="flex flex-col gap-3 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-medium text-foreground">{report.name}</p>
                          <Badge className={getReportStatusClass(report)}>
                            {getReportStatusLabel(report)}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {site?.name || report.siteId}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Submitted {formatDate(report.submittedAt ?? report.generatedAt)}
                        </p>
                      </div>
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/dashboard/jobsites/${report.siteId}`}>Open Jobsite</Link>
                      </Button>
                    </div>
                  )
                })}
              </>
            )}
          </CardContent>
          ) : null}
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                className={sectionToggleHeaderClass}
                aria-label={`${showApprovalQueue ? "Collapse" : "Expand"} ${approvalQueueTitle}`}
                aria-expanded={showApprovalQueue}
                onClick={() => setShowApprovalQueue((current) => !current)}
              >
                <div>
                  <CardTitle>{approvalQueueTitle}</CardTitle>
                  <p className="text-sm text-muted-foreground">
                    {approvalQueueDescription}
                  </p>
                </div>
                {showApprovalQueue ? (
                  <ChevronUp className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                ) : (
                  <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                )}
              </button>
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
                {canReviewPendingJobsites && (
                  <Button asChild variant="outline" size="sm" className={sectionActionButtonClass}>
                    <Link href="/dashboard/pending">Open Pending</Link>
                  </Button>
                )}
              </div>
            </CardHeader>
            {showApprovalQueue ? (
            <CardContent className="space-y-3">
              {approvalQueue.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No jobsites are currently waiting on approval or review.
                </p>
              ) : (
                approvalQueue.slice(0, 5).map((site) => (
                  <div
                    key={site.id}
                    className="rounded-lg border border-border p-4"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium text-foreground">{site.name}</p>
                      <Badge className={getLifecycleBadgeClass(site)}>
                        {getLifecycleLabel(site)}
                      </Badge>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {site.location || "Location pending"}
                    </p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Updated {formatDate(site.reviewRequestedAt ?? site.updatedAt)}
                    </p>
                  </div>
                ))
              )}
            </CardContent>
            ) : null}
          </Card>

          <Card>
            <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                className={sectionToggleHeaderClass}
                aria-label={`${showRecentFinalizedReports ? "Collapse" : "Expand"} Recently Finalized Reports`}
                aria-expanded={showRecentFinalizedReports}
                onClick={() => setShowRecentFinalizedReports((current) => !current)}
              >
                <div>
                  <CardTitle>Recently Finalized Reports</CardTitle>
                  <p className="text-sm text-muted-foreground">
                    The most recent completed inspection reports available to you.
                  </p>
                </div>
                {showRecentFinalizedReports ? (
                  <ChevronUp className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                ) : (
                  <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                )}
              </button>
            </CardHeader>
            {showRecentFinalizedReports ? (
            <CardContent className="space-y-3">
              {recentFinalizedReports.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Finalized inspection reports will appear here once they are completed.
                </p>
              ) : (
                recentFinalizedReports.slice(0, 5).map((report) => {
                  const site = siteById.get(report.siteId)

                  return (
                    <div
                      key={report.id}
                      className="flex flex-col gap-4 rounded-lg border border-border p-4 lg:flex-row lg:items-start lg:justify-between"
                    >
                      <div className="space-y-1">
                        <p className="font-medium text-foreground">{report.name}</p>
                        <p className="text-sm text-muted-foreground">
                          {site?.name || report.siteId}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Finalized {formatDate(report.finalizedAt ?? report.generatedAt)}
                        </p>
                      </div>
                      <div className="flex flex-col gap-3 lg:min-w-[13rem] lg:items-end">
                        <Badge className={getReportStatusClass(report)}>
                          {getReportStatusLabel(report)}
                        </Badge>
                        <div className="flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end lg:w-auto">
                          <Button asChild variant="outline" size="sm" className={sectionActionButtonClass}>
                            <Link href={`/dashboard/jobsites/${report.siteId}`}>
                              <span>Open Jobsite</span>
                              <ArrowRight className="h-4 w-4" />
                            </Link>
                          </Button>
                          {report.fileUrl && (
                            <Button asChild variant="outline" size="sm" className={sectionActionButtonClass}>
                              <a href={report.fileUrl} target="_blank" rel="noreferrer">
                                <span>View PDF</span>
                                <ArrowRight className="h-4 w-4" />
                              </a>
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })
              )}
            </CardContent>
            ) : null}
          </Card>

          {canReviewPendingJobsites && (
            <Card>
              <CardContent className="flex items-start gap-3 p-5">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
                  <ShieldCheck className="h-5 w-5 text-primary" />
                </div>
                <div className="space-y-1">
                  <p className="font-medium text-foreground">Admin workflow notice</p>
                  <p className="text-sm text-muted-foreground">
                    Contractor edits now stay live on active jobsites and set a review flag
                    instead of forcing the whole jobsite back into a pending state.
                  </p>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
