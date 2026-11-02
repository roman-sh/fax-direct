import { FileText, Pencil } from "lucide-react"

import { DocumentPreview } from "@/components/fax-flow/document-preview"
import { SummaryAction } from "@/components/fax-flow/summary-action"
import type { FaxSessionReadyDocument } from "@/shared/session/fax-session.types"

/** Compact attachment row, following Shadcn Space's public Attachment examples. */
export function DocumentSummary({
  document,
  previewPdfUrl,
  onReplace,
  disabled = false,
  readOnly = false,
}: {
  document: FaxSessionReadyDocument
  previewPdfUrl?: string
  onReplace?: () => void
  disabled?: boolean
  /** Transmission summaries have no preview or replacement controls. */
  readOnly?: boolean
}) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-3 rounded-xl border border-border bg-muted/30 p-3">
      <div className="flex min-w-0 flex-[1_1_12rem] items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-card text-brand ring-1 ring-border">
          <FileText aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0 flex-1 text-start">
          <p dir="auto" title={document.originalName} data-clarity-mask="true" className="truncate text-right text-sm font-medium">
            {document.originalName}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span>{document.pageCount === 1 ? "עמוד אחד" : `${document.pageCount} עמודים`}</span>
            <span aria-hidden="true">·</span>
            <bdi dir="ltr">{formatFileSize(document.sizeBytes)}</bdi>
          </div>
        </div>
      </div>
      <span className="sr-only">המסמך מוכן</span>
      {!readOnly ? <div role="group" aria-label="פעולות מסמך" className="ms-auto flex max-w-full flex-wrap items-center gap-2">
        <DocumentPreview
          asButton
          disabled={disabled}
          documentName={document.originalName}
          previewPdfUrl={previewPdfUrl}
        />
        {onReplace ? (
          <SummaryAction
            disabled={disabled}
            onClick={onReplace}
            label="החלפת מסמך"
            text="החלפה"
          >
            <Pencil aria-hidden="true" className="size-3.5" />
          </SummaryAction>
        ) : null}
      </div> : null}
    </div>
  )
}

export function formatFileSize(bytes: number): string {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.ceil(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
