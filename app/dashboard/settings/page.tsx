"use client"

import { useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
import { Bell, CreditCard, Shield, User } from "lucide-react"

import { useAuth } from "@/components/auth/auth-provider"
import { DASHBOARD_PRIMARY_BUTTON_CLASS } from "@/components/dashboard/button-styles"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { fetchClientApi } from "@/lib/client-fetch"

function getInitials(firstName?: string, lastName?: string, fallbackName?: string): string {
  const explicitInitials = `${firstName?.[0] ?? ""}${lastName?.[0] ?? ""}`.trim()
  if (explicitInitials) {
    return explicitInitials.toUpperCase()
  }

  const fallback = (fallbackName ?? "")
    .split(" ")
    .map((part) => part.trim()[0] ?? "")
    .join("")
    .slice(0, 2)

  return fallback.toUpperCase() || "JT"
}

function getRoleLabel(role?: string): string {
  if (role === "super_admin") {
    return "Super Admin"
  }
  if (role === "general_contractor") {
    return "General Contractor"
  }
  if (role === "admin") {
    return "Admin"
  }
  if (role === "inspector") {
    return "Inspector"
  }
  return "User"
}

function getCompanyStatusLabel(status?: "pending_review" | "active" | "archived"): string {
  if (status === "active") {
    return "Active"
  }
  if (status === "archived") {
    return "Archived"
  }
  return "Pending Review"
}

function getCompanyStatusClass(status?: "pending_review" | "active" | "archived"): string {
  if (status === "active") {
    return "bg-success/10 text-success"
  }
  if (status === "archived") {
    return "bg-muted text-muted-foreground"
  }
  return "bg-warning/10 text-warning"
}

export default function SettingsPage() {
  const { user } = useAuth()
  const searchParams = useSearchParams()
  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [securityMessage, setSecurityMessage] = useState("")
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false)

  const profile = useMemo(() => {
    const fallbackParts = user?.name?.split(" ") ?? []
    const firstName = user?.firstName || fallbackParts[0] || ""
    const lastName = user?.lastName || fallbackParts.slice(1).join(" ") || ""

    return {
      firstName,
      lastName,
      email: user?.email || "",
      companyName: user?.companyName || "Company onboarding pending",
      companyPhone: user?.companyPhone || "Not provided during signup",
      roleLabel: getRoleLabel(user?.role),
      companyStatusLabel: getCompanyStatusLabel(user?.companyReviewStatus),
      companyStatusClass: getCompanyStatusClass(user?.companyReviewStatus),
      initials: getInitials(firstName, lastName, user?.name),
    }
  }, [user])

  const initialTab = useMemo(() => {
    const tab = searchParams.get("tab")
    if (tab === "notifications" || tab === "security" || tab === "billing") {
      return tab
    }
    return "profile"
  }, [searchParams])

  const handleUpdatePassword = async () => {
    if (!user?.id) {
      setSecurityMessage("You must be signed in to update your password.")
      return
    }

    if (!currentPassword.trim() || !newPassword.trim() || !confirmPassword.trim()) {
      setSecurityMessage("Complete all password fields before submitting.")
      return
    }

    if (newPassword !== confirmPassword) {
      setSecurityMessage("New password and confirmation do not match.")
      return
    }

    setIsUpdatingPassword(true)
    setSecurityMessage("")

    try {
      await fetchClientApi(`/api/users/${user.id}`, {
        method: "PUT",
        body: JSON.stringify({
          current_password: currentPassword,
          pass: newPassword,
        }),
      })

      setCurrentPassword("")
      setNewPassword("")
      setConfirmPassword("")
      setSecurityMessage("Password updated. You may be asked to sign in again.")
    } catch (error) {
      setSecurityMessage(
        error instanceof Error ? error.message : "Unable to update password."
      )
    } finally {
      setIsUpdatingPassword(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Account Settings</h1>
        <p className="text-muted-foreground">Review your account, company onboarding, and notification preferences.</p>
      </div>

      <Tabs defaultValue={initialTab} className="space-y-6">
        <TabsList className="inline-flex w-full justify-start overflow-x-auto pb-1 [-webkit-overflow-scrolling:touch] sm:w-fit">
          <TabsTrigger value="profile" className="gap-2 shrink-0">
            <User className="h-4 w-4" />
            Profile
          </TabsTrigger>
          <TabsTrigger value="notifications" className="shrink-0 gap-2">
            <Bell className="h-4 w-4" />
            Notifications
          </TabsTrigger>
          <TabsTrigger value="security" className="shrink-0 gap-2">
            <Shield className="h-4 w-4" />
            Security
          </TabsTrigger>
          <TabsTrigger value="billing" className="shrink-0 gap-2">
            <CreditCard className="h-4 w-4" />
            Billing
          </TabsTrigger>
        </TabsList>

        <TabsContent value="profile">
          <Card>
            <CardHeader>
              <CardTitle>Profile Information</CardTitle>
              <CardDescription>
                Account details are hydrated from your current login session and company onboarding record.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="rounded-lg border border-border bg-muted/30 p-4">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-4">
                    <Avatar className="h-16 w-16">
                      <AvatarImage src="" />
                      <AvatarFallback className="bg-muted text-foreground font-semibold border-2 border-border text-xl">
                        {profile.initials}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="font-medium text-foreground">{user?.name || "Authenticated User"}</p>
                      <p className="text-sm text-muted-foreground">{profile.email}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="outline">{profile.roleLabel}</Badge>
                    <Badge className={profile.companyStatusClass}>{profile.companyStatusLabel}</Badge>
                  </div>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="firstName">First Name</Label>
                  <Input id="firstName" value={profile.firstName} readOnly />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="lastName">Last Name</Label>
                  <Input id="lastName" value={profile.lastName} readOnly />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="email">Work Email</Label>
                <Input id="email" type="email" value={profile.email} readOnly />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="company">Company</Label>
                  <Input id="company" value={profile.companyName} readOnly />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="companyPhone">Company Phone</Label>
                  <Input id="companyPhone" type="tel" value={profile.companyPhone} readOnly />
                </div>
              </div>

              <div className="rounded-lg border border-border bg-muted/30 p-4 text-sm text-muted-foreground">
                Profile editing is still being integrated. For this rollout, the page reflects the account and company data captured during signup so contractors can verify what was saved.
              </div>

              <Button className={DASHBOARD_PRIMARY_BUTTON_CLASS} disabled>
                Profile Editing Coming Soon
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="notifications">
          <Card>
            <CardHeader>
              <CardTitle>Notification Preferences</CardTitle>
              <CardDescription>Configure how you receive alerts and updates</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-foreground">Email Notifications</p>
                    <p className="text-sm text-muted-foreground">Receive alerts via email</p>
                  </div>
                  <Switch defaultChecked />
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-foreground">SMS Notifications</p>
                    <p className="text-sm text-muted-foreground">Receive alerts via text message</p>
                  </div>
                  <Switch defaultChecked />
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-foreground">Push Notifications</p>
                    <p className="text-sm text-muted-foreground">Receive alerts in browser</p>
                  </div>
                  <Switch />
                </div>
              </div>

              <div className="border-t border-border pt-6">
                <h4 className="mb-4 font-medium text-foreground">Alert Types</h4>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium text-foreground">High Priority Alerts</p>
                      <p className="text-sm text-muted-foreground">Critical compliance violations</p>
                    </div>
                    <Switch defaultChecked />
                  </div>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium text-foreground">Medium Priority Alerts</p>
                      <p className="text-sm text-muted-foreground">Maintenance warnings</p>
                    </div>
                    <Switch defaultChecked />
                  </div>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium text-foreground">Low Priority Alerts</p>
                      <p className="text-sm text-muted-foreground">Minor observations</p>
                    </div>
                    <Switch />
                  </div>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium text-foreground">Daily Summary</p>
                      <p className="text-sm text-muted-foreground">Daily compliance digest</p>
                    </div>
                    <Switch defaultChecked />
                  </div>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium text-foreground">Weekly Reports</p>
                      <p className="text-sm text-muted-foreground">Weekly compliance summary</p>
                    </div>
                    <Switch defaultChecked />
                  </div>
                </div>
              </div>

              <Button className={DASHBOARD_PRIMARY_BUTTON_CLASS}>Save Preferences</Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="security">
          <Card>
            <CardHeader>
              <CardTitle>Security Settings</CardTitle>
              <CardDescription>Manage your account security</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {securityMessage && (
                <p className="rounded-md border border-border bg-muted/50 px-3 py-2 text-sm text-foreground">
                  {securityMessage}
                </p>
              )}

              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="currentPassword">Current Password</Label>
                  <Input
                    id="currentPassword"
                    type="password"
                    value={currentPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="newPassword">New Password</Label>
                  <Input
                    id="newPassword"
                    type="password"
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirmPassword">Confirm New Password</Label>
                  <Input
                    id="confirmPassword"
                    type="password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                  />
                </div>
              </div>

              <Button
                className={DASHBOARD_PRIMARY_BUTTON_CLASS}
                disabled={isUpdatingPassword}
                onClick={() => void handleUpdatePassword()}
              >
                {isUpdatingPassword ? "Updating Password..." : "Update Password"}
              </Button>

              <div className="border-t border-border pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-foreground">Two-Factor Authentication</p>
                    <p className="text-sm text-muted-foreground">Add an extra layer of security</p>
                  </div>
                  <Button variant="outline">Enable</Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="billing">
          <Card>
            <CardHeader>
              <CardTitle>Billing Information</CardTitle>
              <CardDescription>Manage your subscription and payment methods</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="rounded-lg border border-border p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-foreground">Professional Plan</p>
                    <p className="text-sm text-muted-foreground">$599/site/month • 5 sites</p>
                  </div>
                  <Button variant="outline">Change Plan</Button>
                </div>
              </div>

              <div>
                <h4 className="mb-4 font-medium text-foreground">Payment Method</h4>
                <div className="flex items-center justify-between rounded-lg border border-border p-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-16 items-center justify-center rounded bg-muted">
                      <span className="text-xs font-bold">VISA</span>
                    </div>
                    <div>
                      <p className="font-medium text-foreground">•••• •••• •••• 4242</p>
                      <p className="text-sm text-muted-foreground">Expires 12/27</p>
                    </div>
                  </div>
                  <Button variant="ghost" size="sm">
                    Edit
                  </Button>
                </div>
              </div>

              <Button variant="outline">View Billing History</Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
