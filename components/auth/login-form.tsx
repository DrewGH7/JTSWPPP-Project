"use client"

import type React from "react"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Eye, EyeOff, Loader2 } from "lucide-react"
import { useAuth } from "@/components/auth/auth-provider"
import { getDefaultRouteForRole } from "@/lib/auth/session"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

interface LoginFormProps {
  initialNextPath?: string | null
}

export function LoginForm({ initialNextPath }: LoginFormProps) {
  const router = useRouter()
  const { login, isAuthenticated, isHydrated, user } = useAuth()
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState("")
  const [formData, setFormData] = useState({
    email: "",
    password: "",
    remember: false,
  })
  // `next` is parsed on the server page and passed down; only allow internal dashboard paths.
  const safeNextRoute = useMemo(() => {
    if (!initialNextPath) {
      return null
    }
    // Prevent open redirects by only allowing app-internal dashboard routes.
    if (initialNextPath.startsWith("/dashboard")) {
      return initialNextPath
    }
    return null
  }, [initialNextPath])
  const forgotPasswordHref = useMemo(() => {
    const trimmedEmail = formData.email.trim()
    if (!trimmedEmail) {
      return "/forgot-password"
    }

    return `/forgot-password?email=${encodeURIComponent(trimmedEmail)}`
  }, [formData.email])

  // Redirects users who already have an active client session.
  useEffect(() => {
    if (!isHydrated || !isAuthenticated || !user) {
      return
    }
    router.replace(safeNextRoute ?? getDefaultRouteForRole(user.role))
  }, [isAuthenticated, isHydrated, router, safeNextRoute, user])

  // Uses the AuthProvider login action to establish a client session.
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setErrorMessage("")

    try {
      const result = await login({
        email: formData.email.trim(),
        password: formData.password.trim(),
        remember: formData.remember,
      })

      if (!result.success || !result.user) {
        setErrorMessage(result.error || "Unable to sign in.")
        return
      }

      const nextRoute = safeNextRoute ?? getDefaultRouteForRole(result.user.role)
      router.replace(nextRoute)
      router.refresh()
    } catch {
      setErrorMessage("Unable to sign in due to an unexpected error.")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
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
        <div className="flex items-center justify-between">
          <Label htmlFor="password">Password</Label>
          <Link href={forgotPasswordHref} className="text-sm text-accent hover:underline">
            Forgot password?
          </Link>
        </div>
        <div className="relative">
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            placeholder="Enter your password"
            value={formData.password}
            onChange={(e) => setFormData({ ...formData, password: e.target.value })}
            required
          />
          <button
            type="button"
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {errorMessage && (
        <p className="rounded-md border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive" role="alert">
          {errorMessage}
        </p>
      )}

      <div className="flex items-center space-x-2">
        <Checkbox
          id="remember"
          checked={formData.remember}
          onCheckedChange={(checked) => setFormData({ ...formData, remember: checked as boolean })}
        />
        <label htmlFor="remember" className="text-sm text-muted-foreground">
          Remember me for 30 days
        </label>
      </div>

      <Button type="submit" className="w-full bg-accent text-accent-foreground hover:bg-accent/90" disabled={isLoading}>
        {isLoading ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Signing in...
          </>
        ) : (
          "Sign in"
        )}
      </Button>

      {/* Seeded dev credentials are shown for QA against backend auth routes. */}
      <div className="rounded-lg border border-border bg-muted/30 p-4 text-sm">
        <p className="font-medium text-foreground">Seeded dev accounts</p>
        <div className="mt-2 space-y-1 text-muted-foreground">
          <p>Super Admin: superadmin@jtswppp.com / Password123!</p>
          <p>Admin: admin@jtswppp.com / Password123!</p>
          <p>Inspector: inspector@jtswppp.com / Password123!</p>
          <p>General Contractor: gc@jtswppp.com / Password123!</p>
        </div>
      </div>
    </form>
  )
}
