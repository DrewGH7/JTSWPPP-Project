"use client"

import Link from "next/link"
import Image from "next/image"
import { usePathname } from "next/navigation"
import {
  ChevronLeft,
  ChevronRight,
  X,
  ClipboardCheck,
  Building2,
  LayoutDashboard,
  PlusSquare,
  ShieldCheck,
  TimerReset,
} from "lucide-react"
import { useMemo, useState } from "react"
import type { ComponentType } from "react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/components/auth/auth-provider"
import { hasPermission, type PermissionKey } from "@/lib/auth/permissions"

interface NavItem {
  name: string
  href: string
  icon: ComponentType<{ className?: string }>
  permission?: PermissionKey
}

const navItems: NavItem[] = [
  {
    name: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    name: "Jobsites",
    href: "/dashboard/jobsites",
    icon: Building2,
    permission: "view_assigned_job_sites",
  },
  {
    name: "Management",
    href: "/dashboard/management",
    icon: ShieldCheck,
    permission: "manage_users",
  },
  {
    name: "Pending",
    href: "/dashboard/pending",
    icon: TimerReset,
    permission: "view_pending_job_sites",
  },
  {
    name: "Inspect",
    href: "/dashboard/inspect",
    icon: ClipboardCheck,
    permission: "initiate_inspections",
  },
  {
    name: "New Project",
    href: "/dashboard/new-project",
    icon: PlusSquare,
    permission: "create_job_sites",
  },
]

interface DashboardSidebarProps {
  mobileOpen?: boolean
  onMobileClose?: () => void
}

export function DashboardSidebar({ mobileOpen = false, onMobileClose }: DashboardSidebarProps) {
  const pathname = usePathname()
  const { user } = useAuth()
  const [collapsed, setCollapsed] = useState(false)

  const handleNavClick = () => {
    onMobileClose?.()
  }

  // Sidebar routes are filtered by permission to keep navigation role-aware.
  const visibleNavItems = useMemo(() => {
    if (!user) {
      return []
    }
    return navItems.filter(
      (item) => !item.permission || hasPermission(user.role, item.permission)
    )
  }, [user])

  return (
    <aside
      className={cn(
        "flex h-full flex-col border-r border-border bg-card transition-all duration-300",
        "fixed inset-y-0 left-0 z-40 w-64 -translate-x-full transition-transform duration-300 ease-in-out md:static md:z-auto md:translate-x-0",
        mobileOpen && "translate-x-0",
        "md:shrink-0",
        collapsed ? "md:w-16" : "md:w-64",
      )}
    >
      <div className="flex h-16 items-center justify-between border-b border-border px-4">
        <Link href="/dashboard" className="flex items-center gap-2" onClick={handleNavClick}>
          {(mobileOpen || !collapsed) ? (
            <Image src="/images/jtswppp-20logo.avif" alt="JT SWPPP" width={120} height={36} className="h-9 w-auto" />
          ) : (
            <Image
              src="/images/jtswppp-20logo.avif"
              alt="JT SWPPP"
              width={36}
              height={36}
              className="h-9 w-9 object-contain"
            />
          )}
        </Link>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 shrink-0 md:hidden"
            onClick={onMobileClose}
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="hidden h-8 w-8 md:flex"
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </Button>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto p-2">
        {visibleNavItems.map((item) => {
          const isActive = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href))
          return (
            <Link
              key={item.name}
              href={item.href}
              onClick={handleNavClick}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                isActive
                  ? "bg-accent text-accent-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
                collapsed && "md:justify-center md:px-0",
              )}
              title={collapsed ? item.name : undefined}
            >
              <item.icon className="h-5 w-5 shrink-0" />
              <span className={cn(collapsed && "md:hidden")}>{item.name}</span>
            </Link>
          )
        })}
      </nav>
    </aside>
  )
}
