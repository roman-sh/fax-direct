"use client"

import type { ReactElement, ReactNode } from "react"
import { Dialog } from "@base-ui/react/dialog"
import { ExternalLink, X } from "lucide-react"

/** Shared viewer: full-screen on phones, inset with a backdrop on larger screens. */
export function ViewerDialog({
  open,
  onOpenChange,
  trigger,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  trigger: ReactElement
  children: ReactNode
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Trigger render={trigger} />
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm" />
        <Dialog.Popup
          dir="rtl"
          className="fixed top-1/2 left-1/2 z-50 flex h-dvh w-full max-w-6xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden bg-card/90 backdrop-blur-md outline-none sm:h-[92dvh] sm:w-[calc(100vw-2rem)] sm:rounded-[6px] sm:shadow-[0_24px_80px_-20px_rgba(0,0,0,0.35)] sm:ring-1 sm:ring-black/10"
        >
          {open && children}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export function ViewerDialogHeader({
  title,
  description,
  wrapDescription = false,
  externalUrl,
  onOpenInNewTab,
  closeLabel,
}: {
  title: string
  description: ReactNode
  wrapDescription?: boolean
  externalUrl?: string
  onOpenInNewTab: () => void
  closeLabel: string
}) {
  return (
    <header className="@container/viewer-header flex shrink-0 items-center justify-between gap-3 border-b border-border/50 bg-muted/20 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-5">
      <div className="min-w-0 flex-1">
        <Dialog.Title className="truncate text-base font-semibold">
          {title}
        </Dialog.Title>
        <Dialog.Description
          className={`mt-1 text-sm text-muted-foreground ${wrapDescription ? "leading-6 whitespace-normal" : "truncate"}`}
          data-clarity-mask="true"
        >
          {description}
        </Dialog.Description>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {externalUrl ? (
          <a
            href={externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onOpenInNewTab}
            aria-label="פתיחה בלשונית חדשה"
            title="פתיחה בלשונית חדשה"
            data-clarity-mask="true"
            className="inline-flex size-11 shrink-0 items-center justify-center gap-2 rounded-lg text-sm text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40 @[32rem]/viewer-header:w-auto @[32rem]/viewer-header:px-3"
          >
            <ExternalLink className="size-5" aria-hidden="true" />
            <span className="hidden whitespace-nowrap @[32rem]/viewer-header:inline">
              פתיחה בלשונית חדשה
            </span>
          </a>
        ) : null}
        <Dialog.Close
          type="button"
          aria-label={closeLabel}
          className="flex size-11 shrink-0 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-foreground/5 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
        >
          <X className="size-6" strokeWidth={2.5} aria-hidden="true" />
        </Dialog.Close>
      </div>
    </header>
  )
}
