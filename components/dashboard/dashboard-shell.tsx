"use client"

import { useEffect, useMemo, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/components/auth/auth-provider"
import { DashboardSidebar } from "@/components/dashboard/sidebar"
import { DashboardHeader } from "@/components/dashboard/header"
import { DASHBOARD_PRIMARY_BUTTON_CLASS } from "@/components/dashboard/button-styles"
import { canAccessDashboardPath } from "@/lib/auth/access"
import { getDefaultRouteForRole } from "@/lib/auth/session"

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const { user, isAuthenticated, isHydrated } = useAuth()
  const [mobileOpen, setMobileOpen] = useState(false)

  // Centralized route authorization state used by layout-level gating UI.
  const isRouteAllowed = useMemo(() => {
    if (!user) {
      return false
    }
    return canAccessDashboardPath(user.role, pathname)
  }, [pathname, user])

  // Redirects unauthenticated users to login and unauthorized users to their default route.
  useEffect(() => {
    if (!isHydrated) {
      return
    }

    if (!isAuthenticated || !user) {
      router.replace("/login")
      return
    }

    if (!isRouteAllowed) {
      router.replace(getDefaultRouteForRole(user.role))
      return
    }
  }, [isAuthenticated, isHydrated, isRouteAllowed, router, user])

  if (!isHydrated) {
    return (
      <div className="flex h-screen items-center justify-center bg-muted/30">
        <p className="text-sm text-muted-foreground">Loading session...</p>
      </div>
    )
  }

  if (!isAuthenticated || !user) {
    return (
      <div className="flex h-screen items-center justify-center bg-muted/30">
        <p className="text-sm text-muted-foreground">Redirecting to login...</p>
      </div>
    )
  }

  if (!isRouteAllowed) {
    return (
      <div className="flex h-screen items-center justify-center bg-muted/30 p-6">
        <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 text-center">
          <h1 className="text-xl font-semibold text-foreground">Access Restricted</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Your current role does not have permission to view this section.
          </p>
          <Button
            className={`mt-4 ${DASHBOARD_PRIMARY_BUTTON_CLASS}`}
            onClick={() => router.replace(getDefaultRouteForRole(user.role))}
          >
            Go to my dashboard
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-screen bg-muted/30">
      {/* Mobile overlay */}
      {mobileOpen && (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-black/50 md:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Close menu"
        />
      )}

      <DashboardSidebar
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <DashboardHeader onMobileMenuClick={() => setMobileOpen(true)} />
        <main className="flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-6 lg:p-8 2xl:p-10">
          {children}
        </main>
      </div>
    </div>
  )
}
