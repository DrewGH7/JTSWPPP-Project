import Link from "next/link"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { MapPin, Camera, ArrowRight } from "lucide-react"

// FRONTEND-PLACEHOLDER: legacy static list used for standalone dashboard card prototypes.
const sites = [
  {
    id: "1",
    name: "Downtown Plaza Construction",
    location: "123 Main St, Austin, TX",
    status: "compliant",
    cameras: 6,
    lastInspection: "2 hours ago",
  },
  {
    id: "2",
    name: "Riverside Apartments Phase 2",
    location: "456 River Rd, Austin, TX",
    status: "compliant",
    cameras: 4,
    lastInspection: "4 hours ago",
  },
  {
    id: "3",
    name: "Tech Park Office Complex",
    location: "789 Innovation Blvd, Austin, TX",
    status: "non-compliant",
    cameras: 8,
    lastInspection: "1 hour ago",
  },
  {
    id: "4",
    name: "Westside Retail Center",
    location: "321 Commerce Dr, Austin, TX",
    status: "compliant",
    cameras: 5,
    lastInspection: "30 minutes ago",
  },
  {
    id: "5",
    name: "Harbor View Condos",
    location: "555 Waterfront Way, Austin, TX",
    status: "warning",
    cameras: 6,
    lastInspection: "3 hours ago",
  },
]

export function SitesList() {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Construction Sites</CardTitle>
        <Button variant="outline" size="sm" asChild>
          <Link href="/dashboard/sites">
            View All
            <ArrowRight className="ml-2 h-4 w-4" />
          </Link>
        </Button>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {sites.map((site) => (
            <Link
              key={site.id}
              href={`/dashboard/sites/${site.id}`}
              className="flex flex-col gap-2 rounded-lg border border-border p-4 transition-colors hover:bg-muted/50 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                  <h3 className="font-medium text-card-foreground">{site.name}</h3>
                  <Badge
                    variant={
                      site.status === "compliant" ? "default" : site.status === "warning" ? "secondary" : "destructive"
                    }
                    className={
                      site.status === "compliant"
                        ? "bg-success/10 text-success hover:bg-success/20"
                        : site.status === "warning"
                          ? "bg-warning/10 text-warning hover:bg-warning/20"
                          : ""
                    }
                  >
                    {site.status === "compliant"
                      ? "Compliant"
                      : site.status === "warning"
                        ? "Warning"
                        : "Non-Compliant"}
                  </Badge>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{site.location}</span>
                  </span>
                  <span className="flex items-center gap-1">
                    <Camera className="h-3.5 w-3.5 shrink-0" />
                    {site.cameras} cameras
                  </span>
                </div>
              </div>
              <div className="shrink-0 text-left text-sm text-muted-foreground sm:text-right">
                <p>Last inspection</p>
                <p className="font-medium text-card-foreground">{site.lastInspection}</p>
              </div>
            </Link>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
