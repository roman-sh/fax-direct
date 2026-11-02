"use client"

import { useEffect, useState } from "react"
import { Eye } from "lucide-react"

import { SummaryAction } from "@/components/fax-flow/summary-action"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { ViewerDialog, ViewerDialogHeader } from "@/components/ui/viewer-dialog"

type DocumentPreviewProps = {
  documentName: string
  /** Public sample used by /dev/cards; real sessions leave this unset. */
  previewPdfUrl?: string
  asButton?: boolean
  disabled?: boolean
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
 * @returns A link-style or compact labelled button and modal with a visible close
 * control and a separate-tab fallback. Native PDF support and controls vary
 * by browser; the PDF loads directly from R2, without an external viewer site.
 * This component never writes edits back to the document used for fax delivery.
 */
export function DocumentPreview({
  documentName,
  previewPdfUrl,
  asButton = false,
  disabled = false,
}: DocumentPreviewProps) {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <ViewerDialog
      open={isOpen}
      onOpenChange={setIsOpen}
      trigger={
        asButton ? (
          <SummaryAction
            disabled={disabled}
            label="תצוגה מקדימה"
          >
            <Eye aria-hidden="true" className="size-3.5" />
          </SummaryAction>
        ) : (
          <button
            type="button"
            disabled={disabled}
            className="text-muted-foreground underline decoration-border underline-offset-4 transition-colors hover:text-brand focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            תצוגה מקדימה
          </button>
        )
      }
    >
      {/* Closing unmounts this loader and aborts an unfinished URL request.
          Reopening requests fresh access to the session's PDF. */}
      <PreviewContent
        documentName={documentName}
        previewPdfUrl={previewPdfUrl}
        onOpenInNewTab={() => setIsOpen(false)}
      />
    </ViewerDialog>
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
      <ViewerDialogHeader
        title="תצוגה מקדימה"
        description={<bdi dir="auto">{documentName}</bdi>}
        externalUrl={state.status === "ready" ? state.documentUrl : undefined}
        onOpenInNewTab={onOpenInNewTab}
        closeLabel="סגירת התצוגה המקדימה"
      />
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
