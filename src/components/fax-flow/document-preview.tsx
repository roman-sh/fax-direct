"use client"

import { useEffect, useState } from "react"
import { Dialog } from "@base-ui/react/dialog"
import { ExternalLink, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"

type DocumentPreviewProps = {
  documentName: string
  /** Public sample used by /dev/cards; real sessions leave this unset. */
  previewPdfUrl?: string
}

type PreviewState =
  | { status: "loading" }
  | { status: "ready"; documentUrl: string }
  | { status: "error"; message: string }

type PreviewUrlResponse = {
  url?: unknown
  message?: unknown
}

const PREVIEW_ERROR_MESSAGE = "לא הצלחנו לפתוח את התצוגה המקדימה. נסו שוב."

/**
 * Opens the prepared PDF in the browser's native PDF viewer inside our modal.
 *
 * @param props - Displayed filename and optional public PDF for UI examples.
 * With no sample override, opening requests a one-hour GET URL for the current
 * cookie-backed session. Closing discards the view; reopening requests a new
 * URL. No request is made just because the payment card is mounted.
 * @returns A link-style button and accessible modal with a visible close
 * control and a separate-tab fallback. Native PDF support and controls vary
 * by browser; the PDF loads directly from R2, without an external viewer site.
 * This component never writes edits back to the document used for fax delivery.
 */
export function DocumentPreview({
  documentName,
  previewPdfUrl,
}: DocumentPreviewProps) {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <Dialog.Root open={isOpen} onOpenChange={setIsOpen}>
      <Dialog.Trigger
        type="button"
        className="text-muted-foreground underline decoration-border underline-offset-4 transition-colors hover:text-brand focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
      >
        תצוגה מקדימה
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm" />
        <Dialog.Popup
          dir="rtl"
          className="fixed top-1/2 left-1/2 z-50 flex h-dvh w-full max-w-6xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden bg-card/90 backdrop-blur-md outline-none sm:h-[92dvh] sm:w-[calc(100vw-2rem)] sm:rounded-[6px] sm:shadow-[0_24px_80px_-20px_rgba(0,0,0,0.35)] sm:ring-1 sm:ring-black/10"
        >
          {/* Mount only while open: close aborts an unfinished URL request
              and reopening starts with no old PDF or expired URL in view. */}
          {isOpen && (
            <PreviewContent
              documentName={documentName}
              previewPdfUrl={previewPdfUrl}
              onOpenInNewTab={() => setIsOpen(false)}
            />
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/** Loads access on demand; the browser itself owns PDF loading and rendering. */
function PreviewContent({
  documentName,
  previewPdfUrl,
  onOpenInNewTab,
}: DocumentPreviewProps & { onOpenInNewTab: () => void }) {
  const [state, setState] = useState<PreviewState>({ status: "loading" })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setState({ status: "loading" })

    async function loadPreview() {
      if (previewPdfUrl) {
        setState({ status: "ready", documentUrl: previewPdfUrl })
        return
      }

      try {
        const response = await fetch("/api/session/document/preview", {
          method: "POST",
          cache: "no-store",
          signal: controller.signal,
        })
        const result = (await response.json()) as PreviewUrlResponse

        if (controller.signal.aborted) return

        if (!response.ok || typeof result.url !== "string" || !result.url) {
          setState({
            status: "error",
            message:
              typeof result.message === "string"
                ? result.message
                : PREVIEW_ERROR_MESSAGE,
          })
          return
        }

        setState({ status: "ready", documentUrl: result.url })
      } catch {
        if (!controller.signal.aborted) {
          setState({ status: "error", message: PREVIEW_ERROR_MESSAGE })
        }
      }
    }

    void loadPreview()
    return () => controller.abort()
  }, [previewPdfUrl, attempt])

  return (
    <>
      <header className="@container/preview-header flex shrink-0 items-center justify-between gap-3 border-b border-border/50 bg-muted/20 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-5">
        <div className="min-w-0 flex-1">
          <Dialog.Title className="truncate text-base font-semibold">
            תצוגה מקדימה
          </Dialog.Title>
          <Dialog.Description
            className="mt-1 truncate text-sm text-muted-foreground"
            data-clarity-mask="true"
          >
            <bdi dir="auto">{documentName}</bdi>
          </Dialog.Description>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {state.status === "ready" ? (
            <a
              href={state.documentUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onOpenInNewTab}
              aria-label="פתיחה בלשונית חדשה"
              title="פתיחה בלשונית חדשה"
              data-clarity-mask="true"
              className="inline-flex size-11 shrink-0 items-center justify-center gap-2 rounded-lg text-sm text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40 @[32rem]/preview-header:w-auto @[32rem]/preview-header:px-3"
            >
              <ExternalLink className="size-5" aria-hidden="true" />
              <span className="hidden whitespace-nowrap @[32rem]/preview-header:inline">
                פתיחה בלשונית חדשה
              </span>
            </a>
          ) : null}
          <Dialog.Close
            type="button"
            aria-label="סגירת התצוגה המקדימה"
            className="flex size-11 shrink-0 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-foreground/5 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            <X className="size-6" strokeWidth={2.5} aria-hidden="true" />
          </Dialog.Close>
        </div>
      </header>
      <div className="min-h-0 flex-1">
        <PreviewBody
          state={state}
          onRetry={() => {
            setState({ status: "loading" })
            setAttempt((current) => current + 1)
          }}
        />
      </div>
    </>
  )
}

/** Renders the PDF or its loading/error state without reserving a footer. */
function PreviewBody({
  state,
  onRetry,
}: {
  state: PreviewState
  onRetry: () => void
}) {
  if (state.status === "loading") {
    return (
      <div
        role="status"
        className="flex h-full flex-col items-center justify-center gap-3 p-5 text-center text-muted-foreground"
      >
        <Spinner className="size-7 text-brand" />
        <p>פותחים תצוגה מקדימה…</p>
      </div>
    )
  }

  if (state.status === "error") {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-5 text-center">
        <p role="alert" className="text-sm text-destructive">{state.message}</p>
        <Button type="button" onClick={onRetry}>
          נסו שוב
        </Button>
      </div>
    )
  }

  return (
    // Keep the header's new-tab fallback available even if native embedding
    // silently fails or displays only part of the document.
    <embed
      src={state.documentUrl}
      type="application/pdf"
      title="תצוגה מקדימה של המסמך"
      data-clarity-mask="true"
      className="block h-full w-full bg-white"
    />
  )
}
