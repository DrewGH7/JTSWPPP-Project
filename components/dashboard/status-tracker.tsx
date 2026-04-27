"use client"

import { CheckCircle2, Circle, Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"

type Status = "draft" | "processing" | "submitted" | "approved"

interface StatusTrackerProps {
  currentStatus: Status
}

const statuses: { key: Status; label: string }[] = [
  { key: "draft", label: "Draft" },
  { key: "processing", label: "AI Processing Documents" },
  { key: "submitted", label: "Submitted to City" },
  { key: "approved", label: "Approved" },
]

export function StatusTracker({ currentStatus }: StatusTrackerProps) {
  const currentIndex = statuses.findIndex((s) => s.key === currentStatus)

  return (
    <div className="w-full space-y-4 rounded-lg border border-border bg-card p-6">
      <div className="space-y-2">
        <h3 className="text-lg font-semibold text-foreground">Project Status</h3>
        <p className="text-sm text-muted-foreground">
          Your form data will be automatically routed to AI to generate JT SWPPP compliance documents for faster city
          submission.
        </p>
      </div>
      <div className="relative overflow-x-auto">
        <div className="flex items-center justify-between gap-1 sm:gap-2">
          {statuses.map((status, index) => {
            const isActive = index <= currentIndex
            const isCurrent = index === currentIndex
            const isProcessing = status.key === "processing" && isCurrent
            const isApproved = status.key === "approved" && isActive

            return (
              <div key={status.key} className="relative z-10 flex shrink-0 flex-col items-center">
                <div
                  className={cn(
                    "flex h-12 w-12 items-center justify-center rounded-full border-2 transition-all",
                    isApproved
                      ? "border-accent bg-accent text-accent-foreground"
                      : isActive
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-muted bg-background text-muted-foreground",
                  )}
                >
                  {isProcessing ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : isActive ? (
                    <CheckCircle2 className="h-5 w-5" />
                  ) : (
                    <Circle className="h-5 w-5" />
                  )}
                </div>
                <div className="mt-2 flex flex-col items-center text-center">
                  <p
                    className={cn(
                      "text-[10px] font-medium leading-tight sm:text-xs",
                      isApproved
                        ? "text-accent"
                        : isActive
                          ? "text-primary"
                          : "text-muted-foreground",
                    )}
                  >
                    {status.label}
                  </p>
                </div>
              </div>
            )
          })}
        </div>
        {/* Progress line */}
        <div className="absolute left-0 right-0 top-6 h-0.5 bg-muted">
          <div
            className={cn(
              "h-full transition-all duration-500",
              currentIndex === statuses.length - 1 ? "bg-accent" : "bg-primary",
            )}
            style={{ width: `${(currentIndex / (statuses.length - 1)) * 100}%` }}
          />
        </div>
      </div>
    </div>
  )
}
