"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { AlertTriangle, ArrowRight, LayoutGrid, MapPin, Plus, Rows3 } from "lucide-react"
import { useAuth } from "@/components/auth/auth-provider"
import { apiClient } from "@/lib/api/client"
import { filterReportsForUser, filterSitesForUser } from "@/lib/auth/access"
import { hasPermission } from "@/lib/auth/permissions"
import { fetchClientApi } from "@/lib/client-fetch"
import type { SiteLatestSnapshotPreview } from "@/lib/types"
import type { Alert, Report, Site } from "@/types"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { DASHBOARD_PRIMARY_BUTTON_CLASS } from "@/components/dashboard/button-styles"
import {
  HUB_TABS_ICON_CLASS,
  HUB_TABS_LIST_BASE_CLASS,
  HUB_TABS_TRIGGER_CLASS,
} from "@/components/dashboard/hub-tab-styles"

type JobsitesTab = "jobsites" | "alerts"
type JobsitesSort = "latest" | "oldest" | "name-asc" | "name-desc"
type JobsitesLifecycleFilter = "active" | "archived" | "all"
type JobsitesViewMode = "directory" | "gallery"

function preloadSnapshotPreview(url: string): Promise<void> {
  return new Promise((resolve) => {
    const image = new window.Image()
    image.onload = () => resolve()
    image.onerror = () => resolve()
    image.src = url
  })
}

function normalizeJobsitesTab(value: string | null): JobsitesTab {
  if (value === "alerts") {
    return "alerts"
  }
  return "jobsites"
}

function getSeverityBadgeClass(severity: Alert["severity"]): string {
  if (severity === "critical" || severity === "high") {
    return "bg-destructive/10 text-destructive"
  }
  if (severity === "medium") {
    return "bg-warning/10 text-warning"
  }
  return "bg-muted text-muted-foreground"
}

function getSiteStatusBadgeClass(site: Site): string {
  if (site.lifecycleStatus === "pending" || site.status === "pending") {
    return "bg-muted text-muted-foreground"
  }

  const status = site.status
  if (status === "compliant") {
    return "bg-success/10 text-success"
  }
  if (status === "warning") {
    return "bg-warning/10 text-warning"
  }
  return "bg-destructive/10 text-destructive"
}

function getSiteStatusLabel(site: Site): string {
  if (site.lifecycleStatus === "pending" || site.status === "pending") {
    return "Compliance Pending"
  }

  const status = site.status
  if (status === "compliant") {
    return "Compliant"
  }
  if (status === "warning") {
    return "Warning"
  }
  return "Non-Compliant"
}

function getComplianceBarClass(site: Site): string {
  if (site.status === "pending") {
    return "bg-muted-foreground/40"
  }
  if (site.complianceScore >= 90) {
    return "bg-success"
  }
  if (site.complianceScore >= 80) {
    return "bg-warning"
  }
  return "bg-destructive"
}

function formatDate(value?: string): string {
  if (!value) {
    return "N/A"
  }

  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    return value
  }

  return parsed.toLocaleDateString()
}

function getLifecycleLabel(site: Site): string {
  if (site.lifecycleStatus === "archived") {
    return "Archived"
  }

  if (site.needsReview) {
    return "Inspection Pending"
  }

  return "Active"
}

export default function SitesPage() {
  const { user } = useAuth()
  const searchParams = useSearchParams()

  const [activeTab, setActiveTab] = useState<JobsitesTab>(
    normalizeJobsitesTab(searchParams.get("tab"))
  )
  const [isLoading, setIsLoading] = useState(true)
  const [sites, setSites] = useState<Site[]>([])
  const [alerts, setAlerts] = useState<Alert[]>([])
  const [reports, setReports] = useState<Report[]>([])
  const [latestSnapshotPreviewUrls, setLatestSnapshotPreviewUrls] = useState<
    Record<string, string>
  >({})
  const [searchQuery, setSearchQuery] = useState("")
  const [sortOrder, setSortOrder] = useState<JobsitesSort>("latest")
  const [lifecycleFilter, setLifecycleFilter] =
    useState<JobsitesLifecycleFilter>("active")
  const [viewMode, setViewMode] = useState<JobsitesViewMode>("gallery")

  const canCreateJobSites = Boolean(
    user && hasPermission(user.role, "create_job_sites")
  )

  useEffect(() => {
    setActiveTab(normalizeJobsitesTab(searchParams.get("tab")))
  }, [searchParams])

  useEffect(() => {
    let isMounted = true

    const loadSitesData = async () => {
      if (!user) {
        if (isMounted) {
          setIsLoading(false)
        }
        return
      }

      try {
        const [allSites, allAlerts, allReports] = await Promise.all([
          apiClient.sites.getAll(),
          apiClient.alerts.getAll(),
          apiClient.reports.getAll(),
        ])

        if (!isMounted) {
          return
        }

        const scopedSites = filterSitesForUser(allSites, user)
        const scopedSiteIds = new Set(scopedSites.map((site) => site.id))
        const activeScopedSites = scopedSites.filter((site) => site.lifecycleStatus !== "pending")
        const latestSnapshotPreviews = activeScopedSites.length
          ? await fetchClientApi<SiteLatestSnapshotPreview[]>(
              `/api/sites/snapshot-previews?site_ids=${activeScopedSites
                .map((site) => site.id)
                .join(",")}`
            ).catch(() => [])
          : []

        const nextLatestSnapshotPreviewUrls = Object.fromEntries(
          latestSnapshotPreviews
            .filter((preview) => Boolean(preview.preview_url))
            .map((preview) => [preview.site_id, preview.preview_url] as const)
        )

        await Promise.allSettled(
          Object.values(nextLatestSnapshotPreviewUrls).map((previewUrl) =>
            preloadSnapshotPreview(previewUrl)
          )
        )

        if (!isMounted) {
          return
        }

        setSites(scopedSites.filter((site) => site.lifecycleStatus !== "pending"))
        setLatestSnapshotPreviewUrls(nextLatestSnapshotPreviewUrls)
        setAlerts(
          allAlerts.filter((alert) => scopedSiteIds.has(alert.siteId))
        )
        setReports(filterReportsForUser(allReports, user))
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }

    loadSitesData()
    return () => {
      isMounted = false
    }
  }, [user])

  const siteById = useMemo(
    () => new Map(sites.map((site) => [site.id, site])),
    [sites]
  )

  const alertCountBySiteId = useMemo(() => {
    const counts = new Map<string, number>()
    alerts.forEach((alert) => {
      if (alert.status === "resolved") {
        return
      }
      counts.set(alert.siteId, (counts.get(alert.siteId) || 0) + 1)
    })
    return counts
  }, [alerts])

  const reportCountBySiteId = useMemo(() => {
    const counts = new Map<string, number>()
    reports.forEach((report) => {
      counts.set(report.siteId, (counts.get(report.siteId) || 0) + 1)
    })
    return counts
  }, [reports])

  const filteredSites = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase()
    const lifecycleScopedSites = sites.filter((site) => {
      if (lifecycleFilter === "all") {
        return true
      }

      if (lifecycleFilter === "archived") {
        return site.lifecycleStatus === "archived"
      }

      return site.lifecycleStatus !== "archived"
    })

    const nextSites = normalizedQuery
      ? lifecycleScopedSites.filter(
          (site) =>
            site.name.toLowerCase().includes(normalizedQuery) ||
            site.location.toLowerCase().includes(normalizedQuery)
        )
      : lifecycleScopedSites

    return [...nextSites].sort((left, right) => {
      if (sortOrder === "name-asc") {
        return left.name.localeCompare(right.name)
      }
      if (sortOrder === "name-desc") {
        return right.name.localeCompare(left.name)
      }

      const leftTime = new Date(left.createdAt).getTime()
      const rightTime = new Date(right.createdAt).getTime()

      return sortOrder === "oldest" ? leftTime - rightTime : rightTime - leftTime
    })
  }, [lifecycleFilter, searchQuery, sites, sortOrder])

  const sortedAlerts = useMemo(
    () =>
      [...alerts].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      ),
    [alerts]
  )

  const activeAlerts = useMemo(
    () => sortedAlerts.filter((alert) => alert.status === "active"),
    [sortedAlerts]
  )
  const acknowledgedAlerts = useMemo(
    () => sortedAlerts.filter((alert) => alert.status === "acknowledged"),
    [sortedAlerts]
  )
  const resolvedAlerts = useMemo(
    () => sortedAlerts.filter((alert) => alert.status === "resolved"),
    [sortedAlerts]
  )

  if (isLoading) {
    return (
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-foreground">Jobsites</h1>
        <p className="text-muted-foreground">Loading site assignments...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Jobsites</h1>
          <p className="text-muted-foreground">
            Manage assigned jobsites and monitor active alerts.
          </p>
        </div>
        {canCreateJobSites && (
          <Button
            asChild
            className={DASHBOARD_PRIMARY_BUTTON_CLASS}
          >
            <Link href="/dashboard/new-project">
              <Plus className="mr-2 h-4 w-4" />
              Add New Site
            </Link>
          </Button>
        )}
      </div>

      <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as JobsitesTab)}>
        <TabsList className={`grid w-full grid-cols-2 ${HUB_TABS_LIST_BASE_CLASS}`}>
          <TabsTrigger value="jobsites" className={HUB_TABS_TRIGGER_CLASS}>
            <MapPin className={HUB_TABS_ICON_CLASS} />
            Jobsite List
          </TabsTrigger>
          <TabsTrigger value="alerts" className={HUB_TABS_TRIGGER_CLASS}>
            <AlertTriangle className={HUB_TABS_ICON_CLASS} />
            Alert Feed
          </TabsTrigger>
        </TabsList>

        <TabsContent value="jobsites" className="space-y-4">
          <Card>
            <CardContent className="flex flex-col gap-3 pt-6">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <Input
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search by jobsite name or location"
                  className="lg:max-w-sm"
                />
                <div className="flex flex-col gap-3 sm:flex-row">
                  <Select
                    value={lifecycleFilter}
                    onValueChange={(value) =>
                      setLifecycleFilter(value as JobsitesLifecycleFilter)
                    }
                  >
                    <SelectTrigger className="w-full sm:w-[190px]">
                      <SelectValue placeholder="Filter lifecycle" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="archived">Archived</SelectItem>
                      <SelectItem value="all">All non-pending</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select
                    value={sortOrder}
                    onValueChange={(value) => setSortOrder(value as JobsitesSort)}
                  >
                    <SelectTrigger className="w-full sm:w-[220px]">
                      <SelectValue placeholder="Sort jobsites" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="latest">Latest to Oldest</SelectItem>
                      <SelectItem value="oldest">Oldest to Latest</SelectItem>
                      <SelectItem value="name-asc">Alphabetical A-Z</SelectItem>
                      <SelectItem value="name-desc">Alphabetical Z-A</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">
                  Pending jobsites have moved to the dedicated Pending workflow.
                </p>
                <div className="flex gap-2">
                  <Button
                    variant={viewMode === "gallery" ? "default" : "outline"}
                    size="sm"
                    onClick={() => setViewMode("gallery")}
                  >
                    <LayoutGrid className="mr-2 h-4 w-4" />
                    Gallery
                  </Button>
                  <Button
                    variant={viewMode === "directory" ? "default" : "outline"}
                    size="sm"
                    onClick={() => setViewMode("directory")}
                  >
                    <Rows3 className="mr-2 h-4 w-4" />
                    Directory
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {sites.length === 0 ? (
            <Card>
              <CardContent className="pt-6">
                <p className="text-sm text-muted-foreground">
                  No jobsites are currently assigned to your account.
                </p>
              </CardContent>
            </Card>
          ) : filteredSites.length === 0 ? (
            <Card>
              <CardContent className="pt-6">
                <p className="text-sm text-muted-foreground">
                  No jobsites match the current filter.
                </p>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>
                  {viewMode === "gallery" ? "Jobsite Gallery" : "Jobsite Directory"}
                </CardTitle>
              </CardHeader>
              <CardContent
                className={
                  viewMode === "gallery"
                    ? "grid gap-4 lg:grid-cols-2 xl:grid-cols-3"
                    : "space-y-3"
                }
              >
                {filteredSites.map((site) =>
                  viewMode === "gallery" ? (
                    <div
                      key={site.id}
                      className="flex h-full flex-col overflow-hidden rounded-xl border border-border"
                    >
                      <div className="aspect-[4/3] bg-black">
                        {site.thumbnail ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={site.thumbnail}
                            alt={site.name}
                            className="h-full w-full object-cover"
                            loading="eager"
                          />
                        ) : latestSnapshotPreviewUrls[site.id] ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={latestSnapshotPreviewUrls[site.id]}
                            alt={`${site.name} latest saved snapshot`}
                            className="h-full w-full object-cover"
                            loading="eager"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center bg-muted/40 text-muted-foreground">
                            <MapPin className="h-8 w-8" />
                          </div>
                        )}
                      </div>
                      <div className="flex flex-1 flex-col gap-3 p-4">
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-medium text-foreground">{site.name}</p>
                            <Badge className={getSiteStatusBadgeClass(site)}>
                              {getSiteStatusLabel(site)}
                            </Badge>
                            <Badge variant="outline">{getLifecycleLabel(site)}</Badge>
                          </div>
                          <p className="text-sm text-muted-foreground">
                            {site.location || "Location pending"}
                          </p>
                          <div className="grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
                            <span>Compliance: {site.complianceScore}%</span>
                            <span>Cameras: {site.cameras}</span>
                            <span>Alerts: {alertCountBySiteId.get(site.id) || 0}</span>
                            <span>Reports: {reportCountBySiteId.get(site.id) || 0}</span>
                          </div>
                          {(site.needsReview || !site.lastInspection) && (
                            <Badge className="bg-accent/10 text-accent">Inspection Pending</Badge>
                          )}
                        </div>
                        <div className="mt-auto space-y-3">
                          <div className="h-2 overflow-hidden rounded-full bg-muted">
                            <div
                              className={`h-full rounded-full transition-all ${getComplianceBarClass(site)}`}
                              style={{ width: `${site.complianceScore}%` }}
                            />
                          </div>
                          <Button
                            asChild
                            size="sm"
                            className={`${DASHBOARD_PRIMARY_BUTTON_CLASS} w-full`}
                          >
                            <Link href={`/dashboard/jobsites/${site.id}`}>
                              Open Jobsite
                              <ArrowRight className="ml-2 h-4 w-4" />
                            </Link>
                          </Button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div key={site.id} className="rounded-lg border border-border p-4">
                      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                        <div className="min-w-0 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-medium text-foreground">{site.name}</p>
                            <Badge className={getSiteStatusBadgeClass(site)}>
                              {getSiteStatusLabel(site)}
                            </Badge>
                            <Badge variant="outline">{getLifecycleLabel(site)}</Badge>
                            {(site.needsReview || !site.lastInspection) && (
                              <Badge className="bg-accent/10 text-accent">
                                Inspection Pending
                              </Badge>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5" />
                              {site.location || "Location pending"}
                            </span>
                            <span>Created {formatDate(site.createdAt)}</span>
                          </div>
                          <div className="grid gap-3 text-sm text-muted-foreground sm:grid-cols-4">
                            <span>Compliance: {site.complianceScore}%</span>
                            <span>Cameras: {site.cameras}</span>
                            <span>Alerts: {alertCountBySiteId.get(site.id) || 0}</span>
                            <span>Reports: {reportCountBySiteId.get(site.id) || 0}</span>
                          </div>
                          <div className="h-2 max-w-xl overflow-hidden rounded-full bg-muted">
                            <div
                              className={`h-full rounded-full transition-all ${getComplianceBarClass(site)}`}
                              style={{ width: `${site.complianceScore}%` }}
                            />
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <Button
                            asChild
                            size="sm"
                            className={`${DASHBOARD_PRIMARY_BUTTON_CLASS} min-w-[148px]`}
                          >
                            <Link href={`/dashboard/jobsites/${site.id}`}>
                              Open Jobsite
                              <ArrowRight className="ml-2 h-4 w-4" />
                            </Link>
                          </Button>
                        </div>
                      </div>
                    </div>
                  )
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="alerts" className="space-y-4">
          {sortedAlerts.length === 0 ? (
            <Card>
              <CardContent className="pt-6">
                <p className="text-sm text-muted-foreground">
                  No alerts are available for your assigned jobsites.
                </p>
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <Card>
                  <CardContent className="p-5">
                    <p className="text-2xl font-bold text-foreground">
                      {activeAlerts.length}
                    </p>
                    <p className="text-sm text-muted-foreground">Active Alerts</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-5">
                    <p className="text-2xl font-bold text-foreground">
                      {acknowledgedAlerts.length}
                    </p>
                    <p className="text-sm text-muted-foreground">Acknowledged</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-5">
                    <p className="text-2xl font-bold text-foreground">
                      {resolvedAlerts.length}
                    </p>
                    <p className="text-sm text-muted-foreground">Resolved</p>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader>
                  <CardTitle>Alert Feed</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {sortedAlerts.map((alert) => (
                    <div
                      key={alert.id}
                      className="flex flex-col gap-3 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-medium text-foreground">{alert.title}</p>
                          <Badge className={getSeverityBadgeClass(alert.severity)}>
                            {alert.severity}
                          </Badge>
                          <Badge variant="outline">{alert.status}</Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {siteById.get(alert.siteId)?.name || alert.siteId}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {alert.description}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Detected {new Date(alert.createdAt).toLocaleString()}
                        </p>
                      </div>
                      <Button asChild variant="outline" size="sm" className="w-full sm:w-auto">
                        <Link href={`/dashboard/jobsites/${alert.siteId}`}>
                          Open Jobsite
                        </Link>
                      </Button>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
