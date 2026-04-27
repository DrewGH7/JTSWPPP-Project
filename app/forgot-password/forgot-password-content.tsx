"use client"

import { FormEvent, useState } from "react"
import Link from "next/link"
import { KeyRound, ShieldCheck } from "lucide-react"

import { useAuth } from "@/components/auth/auth-provider"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

interface ForgotPasswordContentProps {
  initialEmail?: string
}

export function ForgotPasswordContent({
  initialEmail = "",
}: ForgotPasswordContentProps) {
  const { user } = useAuth()
  const [email, setEmail] = useState(initialEmail)
  const [helpMessage, setHelpMessage] = useState("")

  const handleReviewOptions = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (!email.trim()) {
      setHelpMessage("Enter the account email so the recovery guidance can stay specific.")
      return
    }

    setHelpMessage(
      `Recovery for ${email.trim()} is currently admin-assisted. Contact an administrator for a temporary password reset, or sign in and update the password from Security Settings if you still know the current password.`
    )
  }

  return (
    <div className="flex min-h-[calc(100vh-6rem)] items-center justify-center px-4 py-10">
      <Card className="w-full max-w-2xl">
        <CardHeader className="space-y-3 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-accent/10">
            <KeyRound className="h-6 w-6 text-accent" />
          </div>
          <CardTitle>Password Help</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="rounded-lg border border-border bg-muted/30 p-4">
            <p className="font-medium text-foreground">Existing users can update their password from Security Settings.</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Use your current password and choose a new one from the in-app security workflow.
              If you do not remember your current password, contact an administrator so they can
              reset your account access.
            </p>
          </div>

          {user ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-success/30 bg-success/5 p-4">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="mt-0.5 h-5 w-5 text-success" />
                  <div>
                    <p className="font-medium text-foreground">You are currently signed in.</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Open the Security tab in Account Settings to change your password now.
                    </p>
                  </div>
                </div>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row">
                <Button asChild className="flex-1">
                  <Link href="/dashboard/settings?tab=security">Open Security Settings</Link>
                </Button>
                <Button asChild variant="outline" className="flex-1">
                  <Link href="/dashboard">Back to Dashboard</Link>
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <form className="space-y-4" onSubmit={handleReviewOptions}>
                <div className="space-y-2">
                  <Label htmlFor="recoveryEmail">Account Email</Label>
                  <Input
                    id="recoveryEmail"
                    type="email"
                    placeholder="name@company.com"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </div>
                <Button type="submit" className="w-full">
                  Review Recovery Options
                </Button>
              </form>

              {helpMessage && (
                <div className="rounded-lg border border-border bg-muted/30 p-4">
                  <p className="text-sm text-muted-foreground">{helpMessage}</p>
                </div>
              )}

              <div className="flex flex-col gap-3 sm:flex-row">
                <Button asChild className="flex-1">
                  <Link href="/login">Return to Login</Link>
                </Button>
                <Button asChild variant="outline" className="flex-1">
                  <Link href="/signup">Create an Account</Link>
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
