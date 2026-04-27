"use client"

import type { ReactNode } from "react"

import { Button } from "@/components/ui/button"

interface DestructiveConfirmationModalProps {
  open: boolean
  title: string
  description: string
  summary?: ReactNode
  cancelLabel?: string
  confirmLabel?: string
  confirmPendingLabel?: string
  isPending?: boolean
  onCancel: () => void
  onConfirm: () => void
}

export function DestructiveConfirmationModal({
  open,
  title,
  description,
  summary,
  cancelLabel = "Cancel",
  confirmLabel = "Delete",
  confirmPendingLabel,
  isPending = false,
  onCancel,
  onConfirm,
}: DestructiveConfirmationModalProps) {
  if (!open) {
    return null
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/70 px-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-border bg-background p-5 shadow-2xl">
        <div className="space-y-2">
          <p className="text-lg font-semibold text-foreground">{title}</p>
          <p className="text-sm text-muted-foreground">{description}</p>
          {summary ? (
            <div className="rounded-xl border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm">
              {summary}
            </div>
          ) : null}
        </div>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onCancel} disabled={isPending}>
            {cancelLabel}
          </Button>
          <Button
            onClick={onConfirm}
            disabled={isPending}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {isPending ? confirmPendingLabel ?? confirmLabel : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}
