"use client"

import { useEffect, useState } from "react"
import { useParams } from "next/navigation"
import { ExternalLink } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { fetchClientApi } from "@/lib/client-fetch"

interface PublicReportListItem {
  id: string
  name: string
  format: string
  size?: string
  generatedAt: string
  submittedAt?: string
  finalizedAt?: string
  fileUrl?: string
}

interface PublicJobsiteReportsPayload {
  jobsite: {
    title: string
    slug: string
  }
  reports: PublicReportListItem[]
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

export default function PublicJobsiteReportsPage() {
  const params = useParams<{ slug: string | string[] }>()
  const slug = Array.isArray(params.slug) ? params.slug[0] : params.slug

  const [isLoading, setIsLoading] = useState(true)
  const [payload, setPayload] = useState<PublicJobsiteReportsPayload | null>(null)
  const [errorMessage, setErrorMessage] = useState("")

  useEffect(() => {
    let isMounted = true

    const loadReports = async () => {
      if (!slug) {
        if (isMounted) {
          setIsLoading(false)
        }
        return
      }

      try {
        const nextPayload = await fetchClientApi<PublicJobsiteReportsPayload>(
          `/api/public/jobsites/${slug}/reports`
        )
        if (!isMounted) {
          return
        }
        setPayload(nextPayload)
      } catch (error) {
        if (isMounted) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "Unable to load public jobsite reports."
          )
        }
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }

    void loadReports()
    return () => {
      isMounted = false
    }
  }, [slug])

  if (isLoading) {
    return (
      <div className="mx-auto flex min-h-screen w-full max-w-4xl items-center justify-center px-6 py-16">
        <p className="text-sm text-muted-foreground">Loading public report portal...</p>
      </div>
    )
  }

  if (errorMessage || !payload) {
    return (
      <div className="mx-auto flex min-h-screen w-full max-w-3xl items-center justify-center px-6 py-16">
        <Card className="w-full">
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">
              {errorMessage || "Public report portal not found."}
            </p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="mx-auto min-h-screen w-full max-w-5xl px-6 py-16">
      <div className="mb-8 space-y-3">
        <Badge variant="outline">Public report portal</Badge>
        <h1 className="text-3xl font-bold text-foreground">{payload.jobsite.title}</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Finalized inspection reports are listed in reverse chronological order.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Finalized Reports</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {payload.reports.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No finalized reports have been published for this jobsite yet.
            </p>
          ) : (
            payload.reports.map((report) => (
              <div key={report.id} className="rounded-lg border border-border p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium text-foreground">{report.name}</p>
                      <Badge className="bg-success/10 text-success">Finalized</Badge>
                      <Badge variant="outline">{report.format.toUpperCase()}</Badge>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Submitted {formatDate(report.submittedAt ?? report.generatedAt)} | Finalized{" "}
                      {formatDate(report.finalizedAt ?? report.generatedAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {report.fileUrl && (
                      <Button asChild size="sm">
                        <a href={report.fileUrl} target="_blank" rel="noreferrer">
                          <ExternalLink className="mr-2 h-4 w-4" />
                          Open PDF
                        </a>
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  )
}
