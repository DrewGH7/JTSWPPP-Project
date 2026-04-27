import Link from "next/link"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { AlertTriangle, ArrowRight, Droplets, Wind, Trash2 } from "lucide-react"
import { cn } from "@/lib/utils"

// FRONTEND-PLACEHOLDER: legacy static alert list used for standalone dashboard card prototypes.
const alerts = [
  {
    id: "1",
    type: "sediment",
    title: "Sediment Discharge Detected",
    site: "Tech Park Office Complex",
    time: "12 minutes ago",
    severity: "high",
    icon: Droplets,
  },
  {
    id: "2",
    type: "bmp",
    title: "BMP Maintenance Required",
    site: "Harbor View Condos",
    time: "2 hours ago",
    severity: "medium",
    icon: Wind,
  },
  {
    id: "3",
    type: "debris",
    title: "Debris Near Storm Drain",
    site: "Tech Park Office Complex",
    time: "4 hours ago",
    severity: "low",
    icon: Trash2,
  },
]

export function RecentAlerts() {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-warning" />
          Recent Alerts
        </CardTitle>
        <Button variant="ghost" size="sm" asChild>
          <Link href="/dashboard/jobsites?tab=alerts">
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {alerts.map((alert) => (
            <Link
              key={alert.id}
              href="/dashboard/jobsites?tab=alerts"
              className="block rounded-lg border border-border p-4 transition-colors hover:bg-muted/50"
            >
              <div className="flex items-start gap-3">
                <div
                  className={cn(
                    "rounded-full p-2",
                    alert.severity === "high"
                      ? "bg-destructive/10 text-destructive"
                      : alert.severity === "medium"
                        ? "bg-warning/10 text-warning"
                        : "bg-muted text-muted-foreground",
                  )}
                >
                  <alert.icon className="h-4 w-4" />
                </div>
                <div className="flex-1 space-y-1">
                  <p className="text-sm font-medium text-card-foreground">{alert.title}</p>
                  <p className="text-xs text-muted-foreground">{alert.site}</p>
                  <p className="text-xs text-muted-foreground">{alert.time}</p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
