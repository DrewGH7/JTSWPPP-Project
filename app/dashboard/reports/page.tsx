"use client"

import { useEffect, useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
import {
  Calendar,
  Download,
  FileText,
  Filter,
  Plus,
  Search,
  Trash2,
} from "lucide-react"
import { useAuth } from "@/components/auth/auth-provider"
import { DestructiveConfirmationModal } from "@/components/dashboard/destructive-confirmation-modal"
import { apiClient } from "@/lib/api/client"
import { filterReportsForUser, filterSitesForUser } from "@/lib/auth/access"
import { hasPermission } from "@/lib/auth/permissions"
import { fetchClientApi } from "@/lib/client-fetch"
import type { Report, ReportType, Site } from "@/types"
import { cn } from "@/lib/utils"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Label } from "@/components/ui/label"
import { DASHBOARD_PRIMARY_BUTTON_CLASS } from "@/components/dashboard/button-styles"
import {
  HUB_TABS_ICON_CLASS,
  HUB_TABS_LIST_BASE_CLASS,
  HUB_TABS_TRIGGER_CLASS,
} from "@/components/dashboard/hub-tab-styles"

type ReportsTab = "library" | "compliance-docs"

function normalizeReportsTab(value: string | null): ReportsTab {
  if (value === "compliance-docs") {
    return "compliance-docs"
  }
  return "library"
}

export default function ReportsPage() {
  const { user } = useAuth()
  const searchParams = useSearchParams()

  const [activeTab, setActiveTab] = useState<ReportsTab>(
    normalizeReportsTab(searchParams.get("tab"))
  )
  const [isLoading, setIsLoading] = useState(true)
  const [statusMessage, setStatusMessage] = useState("")

  const [searchQuery, setSearchQuery] = useState("")
  const [reportTypeFilter, setReportTypeFilter] = useState("all")
  const [reports, setReports] = useState<Report[]>([])
  const [sitesById, setSitesById] = useState<Map<string, Site>>(new Map())

  const [uploadSiteId, setUploadSiteId] = useState("")
  const [uploadReportName, setUploadReportName] = useState("")
  const [uploadReportType, setUploadReportType] = useState<ReportType>("weekly")
  const [reportPendingDelete, setReportPendingDelete] = useState<Report | null>(null)

  const canGenerateReport = Boolean(
    user && hasPermission(user.role, "create_weekly_inspection_report")
  )
  const canDownloadReport = Boolean(
    user && hasPermission(user.role, "download_reports")
  )
  const canManageReports = Boolean(user && hasPermission(user.role, "manage_reports"))
  const canDeleteReports = Boolean(
    user && (user.role === "admin" || user.role === "super_admin")
  )

  useEffect(() => {
    setActiveTab(normalizeReportsTab(searchParams.get("tab")))
  }, [searchParams])

  useEffect(() => {
    let isMounted = true

    const loadReportData = async () => {
      if (!user) {
        if (isMounted) {
          setIsLoading(false)
        }
        return
      }

      const [allSites, allReports] = await Promise.all([
        apiClient.sites.getAll(),
        apiClient.reports.getAll(),
      ])

      if (!isMounted) {
        return
      }

      const scopedSites = filterSitesForUser(allSites, user)
      const scopedReports = filterReportsForUser(allReports, user)
      const sitesMap = new Map(scopedSites.map((site) => [site.id, site]))

      setSitesById(sitesMap)
      setReports(scopedReports)
      if (scopedSites.length > 0) {
        setUploadSiteId(scopedSites[0].id)
      }
      setIsLoading(false)
    }

    loadReportData()
    return () => {
      isMounted = false
    }
  }, [user])

  const visibleReports = useMemo(() => {
    return reports.filter((report) => {
      const typeMatch =
        reportTypeFilter === "all" ? true : report.type === reportTypeFilter
      if (!typeMatch) {
        return false
      }

      if (!searchQuery.trim()) {
        return true
      }

      const siteName = sitesById.get(report.siteId)?.name || ""
      const query = searchQuery.toLowerCase()
      return (
        report.name.toLowerCase().includes(query) ||
        siteName.toLowerCase().includes(query)
      )
    })
  }, [reports, reportTypeFilter, searchQuery, sitesById])

  const complianceSites = useMemo(() => {
    return Array.from(sitesById.values())
      .map((site) => {
        const siteReports = reports
          .filter((report) => report.siteId === site.id)
          .sort(
            (a, b) =>
              new Date(b.generatedAt).getTime() - new Date(a.generatedAt).getTime()
          )

        return {
          site,
          reportCount: siteReports.length,
          latestReport: siteReports[0] ?? null,
        }
      })
      .sort((a, b) => a.site.name.localeCompare(b.site.name))
  }, [reports, sitesById])

  const handleUploadReport = () => {
    if (!canManageReports || !uploadSiteId || !uploadReportName.trim()) {
      setStatusMessage("Provide a report name and target site before uploading.")
      return
    }

    const generatedAt = new Date().toISOString()
    const createdReport: Report = {
      id: `report-local-${Date.now()}`,
      siteId: uploadSiteId,
      name: uploadReportName.trim(),
      type: uploadReportType,
      format: "pdf",
      generatedAt,
      generatedBy: user?.name ?? "System",
      size: "1.1 MB",
    }

    // Local optimistic create for frontend workflow; backend upload endpoint will replace this.
    setReports((previous) => [createdReport, ...previous])
    setUploadReportName("")
    setStatusMessage("Report uploaded.")
  }

  const handleDeleteReport = async (report: Report) => {
    if (!canDeleteReports) {
      return
    }

    try {
      if (report.id.startsWith("report-local-")) {
        setReports((previous) => previous.filter((currentReport) => currentReport.id !== report.id))
      } else {
        await fetchClientApi<{ deleted: boolean; id: string }>(`/api/reports/${report.id}`, {
          method: "DELETE",
        })
        setReports((previous) => previous.filter((currentReport) => currentReport.id !== report.id))
      }
      setStatusMessage(`Deleted report "${report.name}".`)
    } catch (error) {
      setStatusMessage(
        error instanceof Error ? error.message : "Unable to delete the selected report."
      )
    } finally {
      setReportPendingDelete(null)
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-foreground">Reports Management</h1>
        <p className="text-muted-foreground">Loading report access...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Reports Management</h1>
          <p className="text-muted-foreground">
            Manage report files and review compliance coverage across assigned jobsites.
          </p>
        </div>
      </div>

      {statusMessage && (
        <p className="rounded-md border border-border bg-muted/50 px-3 py-2 text-sm text-foreground">
          {statusMessage}
        </p>
      )}

      <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as ReportsTab)}>
        <TabsList className={`grid w-full grid-cols-2 ${HUB_TABS_LIST_BASE_CLASS}`}>
          <TabsTrigger value="library" className={HUB_TABS_TRIGGER_CLASS}>
            <FileText className={HUB_TABS_ICON_CLASS} />
            Report Library
          </TabsTrigger>
          <TabsTrigger value="compliance-docs" className={HUB_TABS_TRIGGER_CLASS}>
            <Calendar className={HUB_TABS_ICON_CLASS} />
            Compliance by Site
          </TabsTrigger>
        </TabsList>

        <TabsContent value="library" className="space-y-4">
          {canManageReports && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Plus className="h-4 w-4 text-accent" />
                  Upload Report
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3 md:grid-cols-4">
                <div className="space-y-2">
                  <Label htmlFor="reportSite">Jobsite</Label>
                  <Select value={uploadSiteId} onValueChange={setUploadSiteId}>
                    <SelectTrigger id="reportSite">
                      <SelectValue placeholder="Select jobsite" />
                    </SelectTrigger>
                    <SelectContent>
                      {Array.from(sitesById.values()).map((site) => (
                        <SelectItem key={site.id} value={site.id}>
                          {site.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="reportName">Report Name</Label>
                  <Input
                    id="reportName"
                    placeholder="Weekly Report - Mar 05"
                    value={uploadReportName}
                    onChange={(event) => setUploadReportName(event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="reportType">Type</Label>
                  <Select
                    value={uploadReportType}
                    onValueChange={(value) => setUploadReportType(value as ReportType)}
                  >
                    <SelectTrigger id="reportType">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="daily">Daily</SelectItem>
                      <SelectItem value="weekly">Weekly</SelectItem>
                      <SelectItem value="monthly">Monthly</SelectItem>
                      <SelectItem value="custom">Custom</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-end">
                  <Button
                    className={`w-full ${DASHBOARD_PRIMARY_BUTTON_CLASS}`}
                    onClick={handleUploadReport}
                  >
                    Upload
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <CardTitle>All Reports</CardTitle>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="relative w-full min-w-0 sm:w-64">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      placeholder="Search reports..."
                      className="w-full pl-9"
                      value={searchQuery}
                      onChange={(event) => setSearchQuery(event.target.value)}
                    />
                  </div>
                  <Select value={reportTypeFilter} onValueChange={setReportTypeFilter}>
                    <SelectTrigger className="w-full sm:w-40">
                      <Filter className="mr-2 h-4 w-4" />
                      <SelectValue placeholder="Filter" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Types</SelectItem>
                      <SelectItem value="weekly">Weekly</SelectItem>
                      <SelectItem value="monthly">Monthly</SelectItem>
                      <SelectItem value="daily">Daily</SelectItem>
                      <SelectItem value="custom">Custom</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {visibleReports.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No reports matched your filters.
                </p>
              ) : (
                <div className="space-y-3">
                  {visibleReports.map((report) => {
                    const site = sitesById.get(report.siteId)
                    const status = site?.status || "compliant"
                    return (
                      <div
                        key={report.id}
                        className="flex flex-col gap-3 rounded-lg border border-border p-4 transition-colors hover:bg-muted/50 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-4">
                          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-accent/10">
                            <FileText className="h-6 w-6 text-accent" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="font-medium text-foreground">{report.name}</p>
                              <Badge
                                variant="outline"
                                className={
                                  status === "compliant"
                                    ? "border-success/50 text-success"
                                    : status === "warning"
                                      ? "border-warning/50 text-warning"
                                      : "border-destructive/50 text-destructive"
                                }
                              >
                                {status === "compliant"
                                  ? "Compliant"
                                  : status === "warning"
                                    ? "Warning"
                                    : "Non-Compliant"}
                              </Badge>
                            </div>
                            <p className="truncate text-sm text-muted-foreground">
                              {site?.name || report.siteId} •{" "}
                              {new Date(report.generatedAt).toLocaleDateString()} •{" "}
                              {report.size || "N/A"}
                            </p>
                          </div>
                        </div>
                        <div className="flex w-full gap-2 sm:w-auto">
                          <Button
                            variant="outline"
                            size="sm"
                            className="w-full sm:w-auto"
                            disabled={!canDownloadReport}
                          >
                            <Download className="mr-2 h-4 w-4" />
                            Download
                          </Button>
                          {canDeleteReports && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-9 w-9 shrink-0 text-muted-foreground hover:text-destructive"
                              onClick={() => setReportPendingDelete(report)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="compliance-docs" className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardContent className="flex items-center gap-3 p-5">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
                  <FileText className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-foreground">{reports.length}</p>
                  <p className="text-sm text-muted-foreground">Total Reports</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-5">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-accent/10">
                  <Calendar className="h-5 w-5 text-accent" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-foreground">
                    {complianceSites.length}
                  </p>
                  <p className="text-sm text-muted-foreground">Assigned Jobsites</p>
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
                    {
                      complianceSites.filter(
                        (entry) => entry.site.status === "compliant"
                      ).length
                    }
                  </p>
                  <p className="text-sm text-muted-foreground">Compliant Sites</p>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Compliance Coverage by Jobsite</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {complianceSites.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No assigned jobsites are available for compliance tracking.
                </p>
              ) : (
                complianceSites.map(({ site, reportCount, latestReport }) => (
                  <div
                    key={site.id}
                    className="flex flex-col gap-3 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-foreground">{site.name}</p>
                        <Badge
                          className={cn(
                            site.status === "compliant" &&
                              "bg-success/10 text-success",
                            site.status === "warning" && "bg-warning/10 text-warning",
                            site.status === "non-compliant" &&
                              "bg-destructive/10 text-destructive"
                          )}
                        >
                          {site.status === "non-compliant" ? "Non-Compliant" : site.status}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {reportCount} reports •{" "}
                        {latestReport
                          ? `Latest: ${new Date(latestReport.generatedAt).toLocaleDateString()}`
                          : "No reports generated yet"}
                      </p>
                    </div>
                    <div className="flex w-full gap-2 sm:w-auto">
                      {canGenerateReport && (
                        <Button variant="outline" size="sm" className="w-full sm:w-auto">
                          Generate Weekly
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full sm:w-auto"
                        disabled={!canDownloadReport || !latestReport}
                      >
                        <Download className="mr-1.5 h-3.5 w-3.5" />
                        Download Latest
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <DestructiveConfirmationModal
        open={Boolean(reportPendingDelete)}
        title="Delete report?"
        description={
          reportPendingDelete?.fileUrl
            ? "This removes the report record and attempts to delete its stored PDF artifact. This cannot be undone."
            : "This removes the report record. This cannot be undone."
        }
        summary={
          reportPendingDelete ? (
            <>
              <p className="font-medium text-foreground">{reportPendingDelete.name}</p>
              <p className="mt-1 text-muted-foreground">
                {sitesById.get(reportPendingDelete.siteId)?.name || reportPendingDelete.siteId}
              </p>
              <p className="mt-1 text-muted-foreground">
                Generated {new Date(reportPendingDelete.generatedAt).toLocaleDateString()}
              </p>
            </>
          ) : null
        }
        cancelLabel="Keep report"
        confirmLabel="Delete report"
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
