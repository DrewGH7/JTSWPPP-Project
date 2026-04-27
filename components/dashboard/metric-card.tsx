import type { LucideIcon } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { ArrowUp, ArrowDown } from "lucide-react"
import { cn } from "@/lib/utils"

interface MetricCardProps {
  title: string
  value: string
  description: string
  icon: LucideIcon
  trend?: "up" | "down"
  iconColor?: string
}

export function MetricCard({
  title,
  value,
  description,
  icon: Icon,
  trend,
  iconColor = "text-accent",
}: MetricCardProps) {
  return (
    <Card>
      <CardContent className="p-6">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm font-medium text-muted-foreground">{title}</p>
            <p className="mt-2 text-3xl font-bold text-card-foreground">{value}</p>
            <div className="mt-1 flex items-center gap-1 text-sm">
              {trend && (
                <>
                  {trend === "up" ? (
                    <ArrowUp className="h-4 w-4 text-success" />
                  ) : (
                    <ArrowDown className="h-4 w-4 text-destructive" />
                  )}
                </>
              )}
              <span className="text-muted-foreground">{description}</span>
            </div>
          </div>
          <div className={cn("rounded-lg bg-accent/10 p-3", iconColor)}>
            <Icon className="h-6 w-6" />
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
