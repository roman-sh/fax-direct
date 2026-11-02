import { Check, FileText } from "lucide-react"

import { DocumentPreview } from "@/components/fax-flow/document-preview"
import type { FaxSessionReadyDocument } from "@/shared/session/fax-session.types"

/** Compact attachment row, following Shadcn Space's public Attachment examples. */
export function DocumentSummary({
  document,
  previewPdfUrl,
}: {
  document: FaxSessionReadyDocument
  previewPdfUrl?: string
}) {
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-xl border border-border bg-muted/30 p-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-card text-brand ring-1 ring-border">
        <FileText aria-hidden="true" className="size-5" />
      </span>
      <div className="min-w-0 flex-1 text-start">
        <p dir="auto" title={document.originalName} data-clarity-mask="true" className="truncate text-sm font-medium">
          {document.originalName}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <span>{document.pageCount === 1 ? "עמוד אחד" : `${document.pageCount} עמודים`}</span>
          <span aria-hidden="true">·</span>
          <bdi dir="ltr">{formatFileSize(document.sizeBytes)}</bdi>
          <span aria-hidden="true">·</span>
          <DocumentPreview documentName={document.originalName} previewPdfUrl={previewPdfUrl} />
        </div>
      </div>
      <Check aria-label="המסמך מוכן" className="size-4 shrink-0 text-success" />
    </div>
  )
}

export function formatFileSize(bytes: number): string {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.ceil(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
