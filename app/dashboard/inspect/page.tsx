"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Check,
  ClipboardCheck,
  FileWarning,
  ShieldAlert,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react"
import { useRouter } from "next/navigation"

import { useAuth } from "@/components/auth/auth-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { DestructiveConfirmationModal } from "@/components/dashboard/destructive-confirmation-modal"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { apiClient } from "@/lib/api/client"
import { filterReportsForUser, filterSitesForUser } from "@/lib/auth/access"
import { hasPermission } from "@/lib/auth/permissions"
import { fetchClientApi } from "@/lib/client-fetch"
import {
  buildSuggestedInspectionReportName,
  countDistinctPendingReviewSites,
  getInspectableSites,
  getPendingInspectionSites,
} from "@/lib/inspection-workflow"
import type { Report, Site, UserRole } from "@/types"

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

function isManagerRole(role: UserRole): boolean {
  return role === "admin" || role === "super_admin"
}

function reportStatusLabel(report: Report): string {
  if (report.workflowStatus === "pending_review") {
    return "Pending review"
  }
  if (report.workflowStatus === "reviewed") {
    return "Reviewed"
  }
  if (report.workflowStatus === "finalized") {
    return report.isPublished ? "Published" : "Finalized"
  }
  return report.workflowStatus ?? "Draft"
}

export default function InspectPage() {
  const { user } = useAuth()
  const [isLoading, setIsLoading] = useState(true)
  const [isMutating, setIsMutating] = useState(false)
  const [sites, setSites] = useState<Site[]>([])
  const [reports, setReports] = useState<Report[]>([])
  const [statusMessage, setStatusMessage] = useState("")
  const [selectedSiteId, setSelectedSiteId] = useState("")
  const [newReportName, setNewReportName] = useState("")
  const [hasAcknowledgedCustomReportName, setHasAcknowledgedCustomReportName] = useState(false)
  const [newReportFileUrl, setNewReportFileUrl] = useState("")
  const [showInitialInspectionQueue, setShowInitialInspectionQueue] = useState(true)
  const [showFinalizedReports, setShowFinalizedReports] = useState(true)
  const [reportPendingDelete, setReportPendingDelete] = useState<Report | null>(null)
  const router = useRouter()

  const canInspect = Boolean(user && hasPermission(user.role, "initiate_inspections"))
  const canReviewAssigned = Boolean(
    user && hasPermission(user.role, "review_assigned_inspections")
  )
  const canPublishReports = Boolean(
    user && hasPermission(user.role, "publish_public_reports")
  )
  const managerOverride = Boolean(user && isManagerRole(user.role))
  const canDeleteReports = managerOverride

  const refreshInspectData = async () => {
    if (!user) {
      return
    }

    const [allSites, allReports] = await Promise.all([
      apiClient.sites.getAll(),
      apiClient.reports.getAll(),
    ])

    setSites(filterSitesForUser(allSites, user))
    setReports(filterReportsForUser(allReports, user))
  }

  useEffect(() => {
    let isMounted = true

    const loadInspectData = async () => {
      if (!user || !canInspect) {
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
          setStatusMessage(
            error instanceof Error ? error.message : "Unable to load inspection queue."
          )
        }
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }

    void loadInspectData()
    return () => {
      isMounted = false
    }
  }, [canInspect, user])

  useEffect(() => {
    const nextInspectableSites = getInspectableSites(sites)

    if (nextInspectableSites.length === 0) {
      if (selectedSiteId) {
        setSelectedSiteId("")
      }
      return
    }

    if (!nextInspectableSites.some((site) => site.id === selectedSiteId)) {
      setSelectedSiteId(nextInspectableSites[0].id)
    }
  }, [selectedSiteId, sites])

  const siteById = useMemo(() => new Map(sites.map((site) => [site.id, site])), [sites])
  const inspectableSites = useMemo(() => getInspectableSites(sites), [sites])

  const pendingReports = useMemo(
    () =>
      reports
        .filter((report) => report.workflowStatus === "pending_review")
        .filter((report) => {
          if (managerOverride) {
            return true
          }

          if (!canReviewAssigned) {
            return false
          }

          if (report.assignedInspectorUserId && report.assignedInspectorUserId !== user?.id) {
            return false
          }

          if (report.reviewedByUserId && report.reviewedByUserId !== user?.id) {
            return false
          }

          return true
        })
        .sort(
          (a, b) =>
            new Date(b.submittedAt ?? b.generatedAt).getTime() -
            new Date(a.submittedAt ?? a.generatedAt).getTime()
        ),
    [canReviewAssigned, managerOverride, reports, user?.id]
  )

  const finalizedReports = useMemo(
    () =>
      reports
        .filter((report) => report.workflowStatus === "finalized")
        .sort(
          (a, b) =>
            new Date(b.finalizedAt ?? b.generatedAt).getTime() -
            new Date(a.finalizedAt ?? a.generatedAt).getTime()
        ),
    [reports]
  )

  const pendingInspectionSites = useMemo(
    () => getPendingInspectionSites(inspectableSites, reports),
    [inspectableSites, reports]
  )

  const pendingReviewSiteCount = useMemo(
    () => countDistinctPendingReviewSites(pendingInspectionSites, pendingReports),
    [pendingInspectionSites, pendingReports]
  )

  const generatedReportName = useMemo(() => {
    if (!selectedSiteId) {
      return ""
    }

    const site = siteById.get(selectedSiteId)
    return buildSuggestedInspectionReportName(site?.name || "Jobsite", new Date(), selectedSiteId)
  }, [selectedSiteId, siteById])

  useEffect(() => {
    setNewReportName(generatedReportName)
    setHasAcknowledgedCustomReportName(false)
  }, [generatedReportName])

  const reportNameValue = newReportName.trim() || generatedReportName
  const hasPendingCustomReportName = Boolean(
    generatedReportName && newReportName.trim() && newReportName.trim() !== generatedReportName
  )
  const showReportNameDecision = hasPendingCustomReportName && !hasAcknowledgedCustomReportName

  const handlePrimeReportForm = (siteId: string) => {
    setSelectedSiteId(siteId)
    setStatusMessage("Inspection form primed for the selected jobsite.")
  }

  const handleInitiateInspection = async () => {
    if (!selectedSiteId) {
      setStatusMessage("Select a jobsite to generate the inspection report.")
      return
    }

    setIsMutating(true)
    setStatusMessage("")
    try {
      const createdReport = await fetchClientApi<Report>("/api/reports", {
        method: "POST",
        body: JSON.stringify({
          site_id: selectedSiteId,
          name: reportNameValue,
          type: "weekly",
          format: "pdf",
          workflow_status: "draft",
          report_path: newReportFileUrl.trim() || null,
          metadata: {
            initiatedFrom: "inspect_page",
          },
        }),
      })
      await refreshInspectData()
      setNewReportName(generatedReportName)
      setNewReportFileUrl("")
      setStatusMessage("Draft report initiated. Select saved snapshots in the audit workspace before running AI.")
      router.push(
        `/audit?report_id=${encodeURIComponent(createdReport.id)}&site_id=${encodeURIComponent(
          selectedSiteId
        )}`
      )
    } catch (error) {
      setStatusMessage(
        error instanceof Error ? error.message : "Unable to initiate the inspection report."
      )
    } finally {
      setIsMutating(false)
    }
  }

  const handlePublishToggle = async (report: Report) => {
    setIsMutating(true)
    setStatusMessage("")
    try {
      await fetchClientApi<Report>(`/api/reports/${report.id}/publish`, {
        method: report.isPublished ? "DELETE" : "POST",
      })
      await refreshInspectData()
      setStatusMessage(
        report.isPublished ? "Public report link disabled." : "Public report link enabled."
      )
    } catch (error) {
      setStatusMessage(
        error instanceof Error ? error.message : "Unable to update public publication."
      )
    } finally {
      setIsMutating(false)
    }
  }

  const handleDeleteReport = async (report: Report) => {
    setIsMutating(true)
    setStatusMessage("")
    try {
      await fetchClientApi<{ deleted: boolean; id: string }>(`/api/reports/${report.id}`, {
        method: "DELETE",
      })
      await refreshInspectData()
      setStatusMessage(`Deleted report "${report.name}".`)
    } catch (error) {
      setStatusMessage(
        error instanceof Error ? error.message : "Unable to delete the selected report."
      )
    } finally {
      setIsMutating(false)
      setReportPendingDelete(null)
    }
  }

  const actionButtonClassName = "w-full gap-2 sm:w-auto sm:min-w-[10.5rem] sm:justify-center"
  const destructiveActionButtonClassName =
    "w-full gap-2 border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive sm:w-auto sm:min-w-[10.5rem] sm:justify-center"
  const sectionToggleHeaderClass =
    "-mx-2 flex w-full items-center justify-between gap-3 rounded-md px-2 py-1 text-left transition-colors hover:bg-muted/50"

  if (isLoading) {
    return (
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-foreground">Inspect</h1>
        <p className="text-muted-foreground">Loading inspection queue...</p>
      </div>
    )
  }

  if (!canInspect) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold text-foreground">Inspect</h1>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">
              Only inspectors, admins, and super admins can access inspection workflows.
            </p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <div>
          <h1 className="text-2xl font-bold text-foreground">Inspect</h1>
          <p className="text-muted-foreground">
            Initiate assigned inspections, move reports through review, and publish finalized PDFs.
          </p>
        </div>
      </div>

      {statusMessage && (
        <p className="rounded-md border border-border bg-muted/50 px-3 py-2 text-sm text-foreground">
          {statusMessage}
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent className="flex items-center gap-3 p-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
              <ClipboardCheck className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">{inspectableSites.length}</p>
              <p className="text-sm text-muted-foreground">Assigned active jobsites</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-warning/10">
              <FileWarning className="h-5 w-5 text-warning" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">{pendingReviewSiteCount}</p>
              <p className="text-sm text-muted-foreground">Jobsites needing review</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-success/10">
              <ClipboardCheck className="h-5 w-5 text-success" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">{pendingReports.length}</p>
              <p className="text-sm text-muted-foreground">Reports awaiting review</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-accent/10">
              <ShieldAlert className="h-5 w-5 text-accent" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">{finalizedReports.length}</p>
              <p className="text-sm text-muted-foreground">Finalized reports</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
            <UploadCloud className="h-5 w-5 text-accent" />
            Initiate Inspection Report
          </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-x-6 gap-y-4 md:grid-cols-[minmax(0,1fr)_auto] xl:grid-cols-[minmax(0,0.95fr)_auto]">
            <div className="order-1 space-y-2">
              <Label className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground/85">
                Jobsite
              </Label>
              <Select value={selectedSiteId} onValueChange={setSelectedSiteId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select jobsite" />
                </SelectTrigger>
                <SelectContent>
                  {inspectableSites.map((site) => (
                    <SelectItem key={site.id} value={site.id}>
                      {site.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="order-3 flex w-full items-end justify-start md:order-2 md:justify-end md:pl-4 xl:pl-6">
              <Button
                className="w-full md:w-auto"
                disabled={isMutating || !selectedSiteId || !reportNameValue}
                onClick={() => void handleInitiateInspection()}
              >
                Start report
              </Button>
            </div>

            <div className="order-2 space-y-2 md:order-3 md:col-span-2 xl:col-span-2">
              <Label className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground/85">
                Report Name
              </Label>
              <Textarea
                placeholder="Report name"
                value={newReportName}
                rows={2}
                className="min-h-[72px] resize-none leading-relaxed"
                onChange={(event) => {
                  setNewReportName(event.target.value)
                  setHasAcknowledgedCustomReportName(false)
                }}
                onBlur={() => {
                  if (!newReportName.trim()) {
                    setNewReportName(generatedReportName)
                    setHasAcknowledgedCustomReportName(false)
                  }
                }}
              />
              {showReportNameDecision && (
                <div className="flex justify-end gap-2">
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8 border-success/40 text-success hover:bg-success/10"
                    disabled={isMutating}
                    onClick={() => setHasAcknowledgedCustomReportName(true)}
                    title="Keep custom report name"
                    aria-label="Keep custom report name"
                  >
                    <Check className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8"
                    disabled={isMutating}
                    onClick={() => {
                      setNewReportName(generatedReportName)
                      setHasAcknowledgedCustomReportName(false)
                    }}
                    title="Reset generated report name"
                    aria-label="Reset generated report name"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>

          <div className="order-4 md:col-span-2 xl:col-span-2">
            <Input
              placeholder="Optional report PDF path or URL"
              value={newReportFileUrl}
              onChange={(event) => setNewReportFileUrl(event.target.value)}
            />
            <p className="mt-2 text-xs text-muted-foreground">
              Leave the PDF path blank if AI/report storage is not ready yet. Finalized reports
              without a file path cannot be published publicly until the PDF is attached later.
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              Report names start with the jobsite name, an inspection report label, the current
              date, and a short jobsite token so they stay easy to search and filter in long
              report lists. The field stays editable, and custom edits can be confirmed or reset
              back to the generated default.
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              Managers now rely on the active inspector already assigned to the jobsite. If no
              single active inspector is assigned, Management should be used to correct the site
              assignment before starting a report.
            </p>
            {inspectableSites.length === 0 && (
              <p className="mt-2 text-xs text-muted-foreground">
                No active jobsites are currently assigned to your inspection scope.
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            className={sectionToggleHeaderClass}
            aria-label={`${showInitialInspectionQueue ? "Collapse" : "Expand"} Initial Inspection Queue`}
            aria-expanded={showInitialInspectionQueue}
            onClick={() => setShowInitialInspectionQueue((current) => !current)}
          >
            <CardTitle>Initial Inspection Queue</CardTitle>
            {showInitialInspectionQueue ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-muted-foreground" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
            )}
          </button>
        </CardHeader>
        {showInitialInspectionQueue ? (
        <CardContent className="space-y-3">
          {pendingInspectionSites.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No active jobsites are currently waiting on an initial inspection report.
            </p>
          ) : (
            pendingInspectionSites.map((site) => (
              <div key={site.id} className="rounded-lg border border-border p-4">
                <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium text-foreground">{site.name}</p>
                      <Badge variant="outline">Inspection pending</Badge>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {site.location || "Location pending"}
                    </p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      No inspection report has been initiated for this active jobsite yet.
                    </p>
                  </div>
                  <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:justify-end">
                    <Button asChild variant="outline" size="sm" className={actionButtonClassName}>
                      <Link href={`/dashboard/jobsites/${site.id}`}>
                        <span>Open Jobsite</span>
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </Button>
                    <Button
                      size="sm"
                      className={actionButtonClassName}
                      disabled={isMutating}
                      onClick={() => handlePrimeReportForm(site.id)}
                    >
                      Use in form
                    </Button>
                  </div>
                </div>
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
            aria-label={`${showFinalizedReports ? "Collapse" : "Expand"} Finalized Reports`}
            aria-expanded={showFinalizedReports}
            onClick={() => setShowFinalizedReports((current) => !current)}
          >
            <CardTitle>Finalized Reports</CardTitle>
            {showFinalizedReports ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-muted-foreground" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
            )}
          </button>
        </CardHeader>
        {showFinalizedReports ? (
        <CardContent className="space-y-3">
          {finalizedReports.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No finalized inspection reports are available yet.
            </p>
          ) : (
            finalizedReports.map((report) => (
              <div key={report.id} className="rounded-lg border border-border p-4">
                <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium text-foreground">{report.name}</p>
                      <Badge variant="outline">{reportStatusLabel(report)}</Badge>
                      {!report.fileUrl && <Badge variant="outline">Awaiting PDF path</Badge>}
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {siteById.get(report.siteId)?.name || report.siteId}
                    </p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Finalized {formatDate(report.finalizedAt)}
                    </p>
                  </div>
                  <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:justify-end">
                    <Button asChild variant="outline" size="sm" className={actionButtonClassName}>
                      <Link href={`/dashboard/jobsites/${report.siteId}`}>
                        <span>Open Jobsite</span>
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </Button>
                    {report.fileUrl && (
                      <Button asChild variant="outline" size="sm" className={actionButtonClassName}>
                        <a href={report.fileUrl} target="_blank" rel="noreferrer">
                          <span>View PDF</span>
                          <ArrowRight className="h-4 w-4" />
                        </a>
                      </Button>
                    )}
                    {canPublishReports && (
                      <Button
                        size="sm"
                        className={actionButtonClassName}
                        disabled={isMutating || !report.fileUrl}
                        onClick={() => void handlePublishToggle(report)}
                      >
                        {report.isPublished ? "Unpublish" : "Publish"}
                      </Button>
                    )}
                    {canDeleteReports && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className={destructiveActionButtonClassName}
                        disabled={isMutating}
                        onClick={() => setReportPendingDelete(report)}
                      >
                        <Trash2 className="h-4 w-4" />
                        <span>Delete Report</span>
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
          <p className="text-xs text-muted-foreground">
            The broader inspector portal workflow is still partially deferred. This page now covers
            the concrete actions needed for initiation, single-reviewer sign-off, and public report
            publication while the AI/PDF generation channel continues to evolve.
          </p>
        </CardContent>
        ) : null}
      </Card>

      <DestructiveConfirmationModal
        open={Boolean(reportPendingDelete)}
        title="Delete finalized report?"
        description={
          reportPendingDelete?.fileUrl
            ? "This removes the finalized report record and attempts to delete its stored PDF artifact. This cannot be undone."
            : "This removes the finalized report record. This cannot be undone."
        }
        summary={
          reportPendingDelete ? (
            <>
              <p className="font-medium text-foreground">{reportPendingDelete.name}</p>
              <p className="mt-1 text-muted-foreground">
                {siteById.get(reportPendingDelete.siteId)?.name || reportPendingDelete.siteId}
              </p>
              <p className="mt-1 text-muted-foreground">
                Finalized {formatDate(reportPendingDelete.finalizedAt)}
              </p>
            </>
          ) : null
        }
        cancelLabel="Keep report"
        confirmLabel="Delete report"
        confirmPendingLabel="Deleting..."
        isPending={isMutating}
        onCancel={() => setReportPendingDelete(null)}
        onConfirm={() => {
          if (reportPendingDelete) {
            void handleDeleteReport(reportPendingDelete)
          }
        }}
      />
    </div>
  )
}
