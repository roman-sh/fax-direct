import { useId, useRef, useState, type DragEvent, type ReactNode } from "react"
import { AnimatePresence, motion } from "motion/react"
import {
  ArrowLeft,
  CircleAlert,
  ExternalLink,
  FileText,
  Upload,
} from "lucide-react"

import { CardHeading } from "@/components/fax-flow/flow-card"
import { ENTRY_LAYOUT_TRANSITION } from "@/components/fax-flow/entry-motion"
import { DocumentSummary, formatFileSize } from "@/components/fax-flow/document-summary"
import type { DocumentSelectionState } from "@/components/fax-flow/use-document-selection"
import type { DocumentUploadState } from "@/components/fax-flow/use-document-upload"
import { LiquidWaveSpinner } from "@/components/shadcn-space/spinner/spinner-10"
import { Button } from "@/components/ui/button"
import { CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { DOCUMENT_STATUS } from "@/shared/session/fax-session-status"
import type {
  FaxDocumentErrorCode,
  FaxSessionDocument,
  FaxSessionReadyDocument,
} from "@/shared/session/fax-session.types"

type DocumentStepProps = {
  document: FaxSessionDocument | null
  file: File | null
  storedDocument: FaxSessionReadyDocument | null
  selection: DocumentSelectionState
  upload: DocumentUploadState
  maxFileBytes: number
  maxPages: number
  onSelectFile: (file: File | null) => void
  onContinue: () => void
  previewPdfUrl?: string
  introPreview?: ReactNode
  recipientForm?: ReactNode
  recipientSummary?: ReactNode
  confirmation?: ReactNode
  isRestoring?: boolean
  isLocked?: boolean
}

export function DocumentStep({
  document,
  file,
  storedDocument,
  selection,
  upload,
  maxFileBytes,
  maxPages,
  onSelectFile,
  onContinue,
  previewPdfUrl,
  introPreview,
  recipientForm,
  recipientSummary,
  confirmation,
  isRestoring = false,
  isLocked = false,
}: DocumentStepProps) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const statusId = useId()
  const [isDragging, setIsDragging] = useState(false)
  const readyDocument = document?.status === DOCUMENT_STATUS.ready
    ? document
    : storedDocument
  const isUploading = upload.status === "uploading"
  const isProcessing = document?.status === DOCUMENT_STATUS.processing
  const isBusy = isUploading || isProcessing
  const hasError =
    selection.status === "invalid" ||
    upload.status === "error" ||
    document?.status === DOCUMENT_STATUS.failed
  const displayedName =
    file?.name ?? document?.originalName ?? storedDocument?.originalName
  const hasDocumentDetails = Boolean(displayedName) || isBusy || hasError
  const isReady = readyDocument !== null && !isBusy && !hasError
  const isConfirming = isReady && Boolean(confirmation) && Boolean(recipientSummary)
  const isPhoneSummary = Boolean(recipientSummary)
  const phonePanel = recipientSummary ?? (isReady ? recipientForm : undefined)
  const isSelectionDisabled = isBusy || isRestoring || isLocked
  const canRetry = file !== null && selection.status === "valid" &&
    (upload.status === "error" ||
      (document?.status === DOCUMENT_STATUS.failed && document.error === "PROCESSING_FAILED"))
  const statusMessage = getDocumentStatusMessage(
    selection,
    upload,
    readyDocument,
    document,
    maxFileBytes,
    maxPages
  )

  function handleFileDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault()
    setIsDragging(false)
    if (!isSelectionDisabled) onSelectFile(event.dataTransfer.files.item(0))
  }

  return (
    <>
      <motion.div layout="position">
        <CardHeading
          title={isConfirming ? "אישור ושליחה" : isReady ? "המסמך ומספר הפקס" : "בחירת המסמך"}
          description={isRestoring ? "משחזרים את פרטי השליחה…" : isConfirming ? "בדקו את פרטי הפקס לפני השליחה." : isReady ? "המסמך מוכן. הזינו את מספר הפקס של הנמען." : "המסמך יעלה אוטומטית לאחר הבחירה."}
        />
      </motion.div>
      <CardContent className="flex min-h-0 flex-1 flex-col gap-4 p-5 sm:p-7">
        <input
          id={inputId}
          ref={inputRef}
          type="file"
          tabIndex={hasDocumentDetails ? -1 : undefined}
          disabled={isSelectionDisabled}
          className="peer sr-only"
          aria-label="בחירת מסמך או תמונה לשליחה"
          aria-describedby={hasDocumentDetails ? statusId : undefined}
          onChange={(event) => {
            const selectedFile = event.currentTarget.files?.item(0)
            // Allow choosing the same file again after a validation failure.
            event.currentTarget.value = ""
            if (selectedFile && !isSelectionDisabled) onSelectFile(selectedFile)
          }}
        />
        {/* Real grid positions change; Motion measures the old/new bounds and
            animates between them, including the stacked mobile layout. */}
        <motion.div
          layout
          layoutId="fax-entry-panels"
          dir="rtl"
          data-entry-layout={isConfirming ? "confirmation" : isReady ? "recipient" : hasDocumentDetails ? "processing" : "intro"}
          className={cn(
            "relative grid flex-1 gap-4 peer-focus-visible:[&_[data-file-trigger]]:ring-3 peer-focus-visible:[&_[data-file-trigger]]:ring-ring/40 md:grid-cols-2",
            (isReady || isPhoneSummary) && "md:grid-rows-[auto_1fr]"
          )}
        >
          <AnimatePresence initial={false} mode="popLayout">
          {!hasDocumentDetails ? <motion.label
            key="upload"
            layout
            initial={false}
            animate={{ opacity: isSelectionDisabled ? 0.6 : 1 }}
            exit={{ opacity: 0, y: -12, transition: { duration: 0.18 } }}
            data-file-trigger
            data-upload-size="full"
            htmlFor={inputId}
            onDragOver={(event) => {
              event.preventDefault()
              event.dataTransfer.dropEffect = isSelectionDisabled ? "none" : "copy"
              if (!isSelectionDisabled) setIsDragging(true)
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsDragging(false)
            }}
            onDrop={handleFileDrop}
            aria-disabled={isSelectionDisabled}
            className={cn(
              "group relative z-10 flex min-w-0 cursor-pointer items-center justify-center rounded-xl border border-input bg-muted/40 text-center transition-colors md:row-start-1",
              "min-h-48 flex-col gap-3 p-5 hover:border-brand/60 hover:bg-brand-subtle/40",
              "md:col-start-2",
              isDragging && "border-brand bg-brand-subtle/60",
              isSelectionDisabled && "cursor-wait"
            )}
          >
            {!isSelectionDisabled && !isDragging ? (
              <span aria-hidden="true" data-upload-border className="fax-upload-border" />
            ) : null}
            <motion.span layout="position" className="flex size-12 items-center justify-center rounded-xl border border-border bg-card text-brand shadow-sm">
              <Upload aria-hidden="true" className="size-6" />
            </motion.span>
            <motion.span layout="position" className="flex flex-col gap-1">
              <span className="text-sm font-semibold">
                בחרו מסמך או תמונה
              </span>
              <span className="text-xs text-muted-foreground">או גררו לכאן קובץ מהמחשב</span>
            </motion.span>
            <span className="text-xs text-muted-foreground">
              עד {maxPages} עמודים · עד <bdi dir="ltr">{formatMegabytes(maxFileBytes)}MB</bdi>
            </span>
          </motion.label> : null}
          </AnimatePresence>
          <AnimatePresence initial={false} mode="popLayout">
          {!hasDocumentDetails && introPreview ? (
            <motion.div key="intro-preview" layout initial={false}
              exit={{ opacity: 0, transition: { duration: 0.18 } }}
              data-intro-preview
              className="relative min-w-0 self-start md:col-start-1 md:row-start-1">
              {introPreview}
            </motion.div>
          ) : null}
          </AnimatePresence>
          <AnimatePresence initial={false} mode="popLayout">
          {hasDocumentDetails ? <motion.div
            key="document"
            layout
            layoutId="fax-document"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12, transition: { duration: 0.18 } }}
            data-document-details
            className="relative z-20 flex min-w-0 flex-col self-start md:col-start-1 md:row-start-1"
          >
            <motion.div layout="position" aria-busy={isBusy} className={cn("flex min-w-0 flex-col gap-4", !isReady && "rounded-xl bg-muted/25 p-4 sm:p-5")}>
              {hasDocumentDetails ? <>
                {isBusy ? <LiquidWaveSpinner size="sm" hideText className="bg-transparent text-brand" /> : null}
                {isReady && readyDocument ? (
                  <DocumentSummary document={readyDocument} previewPdfUrl={previewPdfUrl}
                    disabled={isSelectionDisabled}
                    onReplace={() => { if (!isSelectionDisabled) inputRef.current?.click() }} />
                ) : displayedName ? (
                  <div className="flex min-w-0 items-center gap-3 rounded-xl border border-border bg-card p-3">
                    <FileText aria-hidden="true" className="size-6 shrink-0 text-brand" />
                    <div className="min-w-0 flex-1">
                      <p dir="auto" title={displayedName} data-clarity-mask="true" className="truncate text-right text-sm font-medium">{displayedName}</p>
                      <p className="mt-1 text-xs text-muted-foreground"><bdi dir="ltr">{formatFileSize(file?.size ?? document?.sizeBytes ?? 0)}</bdi></p>
                    </div>
                    {hasError ? <CircleAlert aria-hidden="true" className="size-4 shrink-0 text-destructive" /> : null}
                  </div>
                ) : null}
                <p id={statusId} role={hasError ? "alert" : "status"} className={cn("text-center text-sm leading-relaxed text-muted-foreground", hasError && "text-destructive", isReady && "sr-only")}>
                  {statusMessage}
                  {isBusy && !isPhoneSummary ? <span className="mt-1 block text-xs">בסיום תוכלו להזין את מספר הפקס.</span> : null}
                </p>
                {hasError && !isBusy ? <div data-document-recovery className="flex flex-wrap justify-center gap-2">
                  {canRetry ? <Button type="button" variant="outline" disabled={isSelectionDisabled} onClick={() => { if (!isSelectionDisabled) onContinue() }}>נסו שוב</Button> : null}
                  <Button type="button" variant="outline" disabled={isSelectionDisabled}
                    onClick={() => { if (!isSelectionDisabled) inputRef.current?.click() }}>
                    בחרו מסמך אחר
                  </Button>
                </div> : null}
              </> : null}
            </motion.div>
          </motion.div> : null}
          </AnimatePresence>
          <AnimatePresence initial={false} mode="popLayout">
          {phonePanel ? (
            <motion.div
              key="recipient"
              layout
              layoutId="fax-recipient"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12, transition: { duration: 0.18 } }}
              transition={{ ...ENTRY_LAYOUT_TRANSITION, opacity: { duration: 0.3, delay: 0.15 } }}
              data-recipient-panel
              data-recipient-summary={isPhoneSummary || undefined}
              className={cn(
                "relative flex min-w-0",
                isPhoneSummary ? "self-start md:col-start-1 md:row-start-2" : "py-4 sm:p-5 md:col-start-2 md:row-start-1 md:row-span-2"
              )}
            >
              <motion.div layout="position" className="flex w-full min-w-0">{phonePanel}</motion.div>
            </motion.div>
          ) : null}
          </AnimatePresence>
          <AnimatePresence initial={false} mode="popLayout">
            {isConfirming ? (
              <motion.div
                key="confirmation"
                layout="position"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12, transition: { duration: 0.18 } }}
                transition={{ ...ENTRY_LAYOUT_TRANSITION, opacity: { duration: 0.3, delay: 0.15 } }}
                data-confirmation-panel
                className="relative min-w-0 md:col-start-2 md:row-start-1 md:row-span-2"
              >
                {confirmation}
              </motion.div>
            ) : null}
          </AnimatePresence>
        </motion.div>
        {!isReady ? <motion.p layout="position" className="text-center text-sm text-muted-foreground">
          צריכים לאחד תמונות או לסדר עמודים?{" "}
          <a
            href="https://simplepdf.com/editor"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-brand focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            הכינו את המסמך ב־<bdi dir="ltr">SimplePDF</bdi>
            <ExternalLink aria-hidden="true" className="size-3.5" />
          </a>
        </motion.p> : null}
        {isReady && !phonePanel ? <div className="flex justify-end">
          <Button
            type="button"
            size="lg"
            onClick={onContinue}
            className="min-w-32"
          >
            המשך
            <ArrowLeft data-icon="inline-end" />
          </Button>
        </div> : null}
      </CardContent>
    </>
  )
}

function getDocumentStatusMessage(
  selection: DocumentSelectionState,
  upload: DocumentUploadState,
  storedDocument: FaxSessionReadyDocument | null,
  document: FaxSessionDocument | null,
  maxFileBytes: number,
  maxPages: number
): string | null {
  if (upload.status === "uploading") {
    return "מעלים ושומרים את המסמך…"
  }

  if (document?.status === DOCUMENT_STATUS.processing) {
    return "בודקים ומכינים את המסמך…"
  }

  if (upload.status === "error") {
    return upload.message
  }

  if (selection.status === "invalid") {
    return selection.message
  }

  if (document?.status === DOCUMENT_STATUS.failed) {
    return getDocumentErrorMessage(
      document.error,
      maxFileBytes,
      maxPages
    )
  }

  if (storedDocument) {
    return "המסמך מוכן לשליחה."
  }

  if (selection.status === "valid") {
    return "המסמך נבחר."
  }

  return "לאחר ההעלאה נציג את מספר העמודים ותצוגה מקדימה."
}

export function getDocumentErrorMessage(
  error: FaxDocumentErrorCode,
  maxFileBytes: number,
  maxPages: number
): string {
  switch (error) {
    case "ENCRYPTED_PDF":
      return "לא ניתן לשלוח קובץ PDF שדורש סיסמה לפתיחה."
    case "EMPTY_PDF":
      return "קובץ ה-PDF ריק."
    case "FILE_TOO_LARGE":
      return `גודל הקובץ המרבי הוא ${formatMegabytes(maxFileBytes)}MB.`
    case "INVALID_FILE_TYPE":
      return "סוג הקובץ אינו נתמך. בדקו את רשימת הקבצים הנתמכים."
    case "INVALID_IMAGE":
      return "לא הצלחנו לקרוא את קובץ התמונה."
    case "INVALID_PDF":
      return "לא הצלחנו לקרוא את קובץ ה-PDF."
    case "TOO_MANY_PAGES":
      return `ניתן לשלוח עד ${maxPages} עמודים בפקס.`
    case "PROCESSING_FAILED":
      return "לא הצלחנו להכין את המסמך. נסו שוב."
  }
}

function formatMegabytes(bytes: number): string {
  return Number.isInteger(bytes / 1024 / 1024)
    ? String(bytes / 1024 / 1024)
    : (bytes / 1024 / 1024).toFixed(1)
}
