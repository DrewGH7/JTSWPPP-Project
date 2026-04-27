"use client"

import type React from "react"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/components/auth/auth-provider"
import { registerPublicContractorAndStartSession } from "@/lib/auth/public-signup"
import { getDefaultRouteForRole } from "@/lib/auth/session"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Eye, EyeOff, Loader2 } from "lucide-react"
import Link from "next/link"

function splitFullName(value: string): { firstName: string; lastName: string } | null {
  const parts = value.trim().split(/\s+/).filter(Boolean)
  if (parts.length < 2) {
    return null
  }

  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" "),
  }
}

export function SignupForm() {
  const router = useRouter()
  const { login, isAuthenticated, isHydrated, user } = useAuth()
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState("")
  const [successMessage, setSuccessMessage] = useState("")
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    company: "",
    companyPhone: "",
    password: "",
    terms: false,
  })

  // Keep authenticated users out of the public signup flow.
  useEffect(() => {
    if (!isHydrated || !isAuthenticated || !user) {
      return
    }

    router.replace(getDefaultRouteForRole(user.role))
  }, [isAuthenticated, isHydrated, router, user])

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setErrorMessage("")
    setSuccessMessage("")

    const parsedName = splitFullName(formData.name)
    if (!parsedName) {
      setErrorMessage("Enter your full name so we can create your contractor account.")
      return
    }

    setIsLoading(true)
    try {
      const signupResult = await registerPublicContractorAndStartSession({
        payload: {
          first_name: parsedName.firstName,
          last_name: parsedName.lastName,
          email: formData.email.trim(),
          pass: formData.password,
          company_name: formData.company.trim(),
          company_phone: formData.companyPhone.trim() || undefined,
          remember: true,
        },
        login,
      })

      if (!signupResult.success || !signupResult.user) {
        setErrorMessage(signupResult.error || "Unable to create account.")
        return
      }

      setSuccessMessage("Account created. Redirecting to your dashboard...")
      router.replace(getDefaultRouteForRole(signupResult.user.role))
      router.refresh()
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to create account due to an unexpected error."
      )
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {errorMessage && (
        <p className="rounded-md border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive">
          {errorMessage}
        </p>
      )}

      {successMessage && (
        <div className="space-y-3 rounded-md border border-success/20 bg-success/5 p-3 text-sm text-success">
          <p>{successMessage}</p>
          <Button asChild variant="outline" size="sm">
            <Link href="/dashboard">Continue to dashboard</Link>
          </Button>
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="name">Full Name</Label>
        <Input
          id="name"
          type="text"
          placeholder="John Smith"
          value={formData.name}
          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
          required
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="email">Work Email</Label>
        <Input
          id="email"
          type="email"
          placeholder="name@company.com"
          value={formData.email}
          onChange={(e) => setFormData({ ...formData, email: e.target.value })}
          required
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="company">Company Name</Label>
        <Input
          id="company"
          type="text"
          placeholder="Your Construction Company"
          value={formData.company}
          onChange={(e) => setFormData({ ...formData, company: e.target.value })}
          required
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="companyPhone">Company Phone</Label>
        <Input
          id="companyPhone"
          type="tel"
          placeholder="Optional"
          value={formData.companyPhone}
          onChange={(e) => setFormData({ ...formData, companyPhone: e.target.value })}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="password">Password</Label>
        <div className="relative">
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            placeholder="Create a password"
            value={formData.password}
            onChange={(e) => setFormData({ ...formData, password: e.target.value })}
            required
          />
          <button
            type="button"
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            onClick={() => setShowPassword(!showPassword)}
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        <p className="text-xs text-muted-foreground">
          Contractor self-signup creates a general contractor account with pending company review.
        </p>
      </div>

      <div className="flex items-start space-x-2">
        <Checkbox
          id="terms"
          checked={formData.terms}
          onCheckedChange={(checked) => setFormData({ ...formData, terms: checked as boolean })}
          required
        />
        <label htmlFor="terms" className="text-sm leading-tight text-muted-foreground">
          I agree to the{" "}
          <Link href="/terms" className="text-accent hover:underline">
            Terms of Service
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="text-accent hover:underline">
            Privacy Policy
          </Link>
        </label>
      </div>

      <Button
        type="submit"
        className="w-full bg-accent text-accent-foreground hover:bg-accent/90"
        disabled={isLoading || !formData.terms}
      >
        {isLoading ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Creating account...
          </>
        ) : (
          "Create account"
        )}
      </Button>
    </form>
  )
}
