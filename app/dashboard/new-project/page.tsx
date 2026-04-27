"use client"

import type React from "react"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { FileUp, PlusCircle, User } from "lucide-react"

import { useAuth } from "@/components/auth/auth-provider"
import { StatusTracker } from "@/components/dashboard/status-tracker"
import { DASHBOARD_PRIMARY_BUTTON_CLASS } from "@/components/dashboard/button-styles"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { apiClient } from "@/lib/api/client"
import type { Company } from "@/types"

export default function NewProjectPage() {
  const router = useRouter()
  const { grantSiteAccess, user } = useAuth()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [status, setStatus] = useState<"draft" | "processing" | "submitted" | "approved">("draft")
  const [errorMessage, setErrorMessage] = useState("")
  const [companies, setCompanies] = useState<Company[]>([])
  const [isLoadingCompanies, setIsLoadingCompanies] = useState(false)
  const [selectedCompanyId, setSelectedCompanyId] = useState("")

  const requiresCompanySelection = user?.role === "super_admin" && !user.companyId
  const adminMissingCompanyScope = user?.role === "admin" && !user.companyId

  useEffect(() => {
    if (user?.companyId) {
      setSelectedCompanyId(user.companyId)
    }
  }, [user?.companyId])

  useEffect(() => {
    let isMounted = true

    const loadCompanies = async () => {
      if (!requiresCompanySelection) {
        return
      }

      setIsLoadingCompanies(true)
      try {
        const allCompanies = await apiClient.companies.getAll()
        if (!isMounted) {
          return
        }
        setCompanies(allCompanies)
      } catch (error) {
        if (!isMounted) {
          return
        }
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Unable to load companies for project creation."
        )
      } finally {
        if (isMounted) {
          setIsLoadingCompanies(false)
        }
      }
    }

    void loadCompanies()

    return () => {
      isMounted = false
    }
  }, [requiresCompanySelection])

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setIsSubmitting(true)
    setStatus("processing")
    setErrorMessage("")

    try {
      const form = event.currentTarget as HTMLFormElement
      const formData = new FormData(form)

      if (adminMissingCompanyScope) {
        throw new Error(
          "Your admin account is not linked to a company. Ask a super admin to update your account before creating a project."
        )
      }

      const resolvedCompanyId = user?.companyId?.trim() || selectedCompanyId.trim()

      if (!resolvedCompanyId) {
        throw new Error("Select a company before creating a project.")
      }

      const stagedPdfNames = formData
        .getAll("projectDocs")
        .filter((entry): entry is File => entry instanceof File && Boolean(entry.name))
        .map((file) => file.name)

      const createdSite = await apiClient.sites.create({
        companyId: resolvedCompanyId,
        name: String(formData.get("siteName") ?? "").trim(),
        startDate: String(formData.get("startDate") ?? "").trim(),
        estimatedCompletion: String(formData.get("estimatedCompletion") ?? "").trim(),
        contactName: String(formData.get("contactName") ?? "").trim(),
        contactPhone: String(formData.get("contactPhone") ?? "").trim(),
        contactEmail: String(formData.get("contactEmail") ?? "").trim(),
        metadata: stagedPdfNames.length ? { stagedPdfNames } : undefined,
      })

      grantSiteAccess(createdSite.id)
      setStatus("submitted")
      router.push(`/dashboard/jobsites/${createdSite.id}?created=1`)
    } catch (error) {
      setStatus("draft")
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to create project. Please try again."
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-[calc(100vh-8rem)] flex-col items-center justify-center p-6">
      <div className="w-full max-w-3xl space-y-6">
        <StatusTracker currentStatus={status} />

        <Card className="w-full">
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-accent/10">
              <PlusCircle className="h-6 w-6 text-accent" />
            </div>
            <CardTitle className="text-2xl">New Project</CardTitle>
            <CardDescription>
              Create a pending jobsite project with the minimum contractor intake fields.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {errorMessage && (
              <p className="mb-4 rounded-md border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive">
                {errorMessage}
              </p>
            )}

            <form onSubmit={handleSubmit} className="space-y-6">
              {adminMissingCompanyScope && (
                <p className="rounded-md border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive">
                  Your admin account is not linked to a company yet. A super admin must assign your company scope before you can create a project.
                </p>
              )}

              {requiresCompanySelection && (
                <div className="space-y-2">
                  <Label htmlFor="companyId">Company</Label>
                  <Select
                    value={selectedCompanyId}
                    onValueChange={setSelectedCompanyId}
                    disabled={isLoadingCompanies || isSubmitting}
                  >
                    <SelectTrigger id="companyId" className="w-full">
                      <SelectValue
                        placeholder={
                          isLoadingCompanies ? "Loading companies..." : "Select a company"
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {companies.map((company) => (
                        <SelectItem key={company.id} value={company.id}>
                          {company.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Super admins must choose which company will own the new project.
                  </p>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="siteName">Project Name</Label>
                <Input
                  id="siteName"
                  name="siteName"
                  placeholder="e.g., Oak Ridge Estates Lot 14"
                  required
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="startDate">Project Start Date</Label>
                  <Input id="startDate" name="startDate" type="date" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="estimatedCompletion">Estimated Completion Date</Label>
                  <Input
                    id="estimatedCompletion"
                    name="estimatedCompletion"
                    type="date"
                  />
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                  <User className="h-4 w-4" />
                  Site Contact Information
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="contactName">Site Contact Name</Label>
                    <Input
                      id="contactName"
                      name="contactName"
                      placeholder="Optional"
                    />
                  </div>
                  <div>
                    <Label htmlFor="contactPhone">Site Contact Number</Label>
                    <Input
                      id="contactPhone"
                      name="contactPhone"
                      type="tel"
                      placeholder="Optional"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Label htmlFor="contactEmail">Site Contact Email</Label>
                    <Input
                      id="contactEmail"
                      name="contactEmail"
                      type="email"
                      placeholder="Optional"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3 rounded-lg border border-border p-4">
                <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                  <FileUp className="h-4 w-4" />
                  Supporting PDFs
                </div>
                <div className="space-y-2">
                  <Label htmlFor="projectDocs">Upload PDFs</Label>
                  <Input
                    id="projectDocs"
                    name="projectDocs"
                    type="file"
                    accept=".pdf,application/pdf"
                    multiple
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  PDF names will be staged with the jobsite record for now. File storage
                  wiring remains a follow-up integration item.
                </p>
              </div>

              <Button
                type="submit"
                size="lg"
                className={`w-full ${DASHBOARD_PRIMARY_BUTTON_CLASS}`}
                disabled={
                  isSubmitting ||
                  adminMissingCompanyScope ||
                  (requiresCompanySelection &&
                    (isLoadingCompanies || !selectedCompanyId.trim()))
                }
              >
                {isSubmitting ? "Creating Project..." : "Create Project"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
