"use client"

import { useEffect, useState } from "react"
import { useParams } from "next/navigation"
import { AlertCircle, ExternalLink, FileText } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { fetchClientApi } from "@/lib/client-fetch"

interface PublicReportPayload {
  id?: string
  name?: string
  jobsiteTitle: string
  submittedAt: string
  finalizedAt?: string
  reportAvailable: boolean
  fileUrl?: string
}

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

export default function PublicReportPage() {
  const params = useParams<{ id: string | string[] }>()
  const reportId = Array.isArray(params.id) ? params.id[0] : params.id

  const [isLoading, setIsLoading] = useState(true)
  const [payload, setPayload] = useState<PublicReportPayload | null>(null)
  const [errorMessage, setErrorMessage] = useState("")

  useEffect(() => {
    let isMounted = true

    const loadReport = async () => {
      if (!reportId) {
        if (isMounted) {
          setIsLoading(false)
        }
        return
      }

      try {
        const nextPayload = await fetchClientApi<PublicReportPayload>(
          `/api/public/reports/${reportId}`
        )
        if (!isMounted) {
          return
        }
        setPayload(nextPayload)
      } catch (error) {
        if (isMounted) {
          setErrorMessage(
            error instanceof Error ? error.message : "Unable to load the public report."
          )
        }
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }

    void loadReport()
    return () => {
      isMounted = false
    }
  }, [reportId])

  if (isLoading) {
    return (
      <div className="mx-auto flex min-h-screen w-full max-w-3xl items-center justify-center px-6 py-16">
        <p className="text-sm text-muted-foreground">Loading public report...</p>
      </div>
    )
  }

  if (errorMessage || !payload) {
    return (
      <div className="mx-auto flex min-h-screen w-full max-w-3xl items-center justify-center px-6 py-16">
        <Card className="w-full">
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">
              {errorMessage || "Public report not found."}
            </p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="mx-auto min-h-screen w-full max-w-3xl px-6 py-16">
      <Card>
        <CardHeader>
          <CardTitle>{payload.jobsiteTitle}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {!payload.reportAvailable ? (
            <div className="flex items-start gap-3 rounded-lg border border-border bg-muted/40 p-4">
              <AlertCircle className="mt-0.5 h-5 w-5 text-warning" />
              <div className="space-y-1">
                <p className="font-medium text-foreground">Inspection report pending</p>
                <p className="text-sm text-muted-foreground">
                  Submitted {formatDate(payload.submittedAt)}
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-lg border border-border p-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-success/10">
                    <FileText className="h-5 w-5 text-success" />
                  </div>
                  <div className="space-y-1">
                    <p className="font-medium text-foreground">
                      {payload.name || "Finalized inspection report"}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Submitted {formatDate(payload.submittedAt)}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Finalized {formatDate(payload.finalizedAt)}
                    </p>
                  </div>
                </div>
              </div>

              {payload.fileUrl && (
                <Button asChild>
                  <a href={payload.fileUrl} target="_blank" rel="noreferrer">
                    <ExternalLink className="mr-2 h-4 w-4" />
                    Open finalized PDF
                  </a>
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
