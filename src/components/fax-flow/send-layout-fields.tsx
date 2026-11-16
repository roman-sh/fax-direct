"use client"

import { parsePhoneNumberFromString } from "libphonenumber-js/max"
import { Check, ExternalLink, FileText, Phone, Upload, X } from "lucide-react"
import { useRef, useState, type ReactNode } from "react"

import { formatFileSize } from "@/components/fax-flow/document-summary"
import { SupportedFormatsPopover } from "@/components/supported-formats-popover"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { ACCEPTED_DOCUMENT_FORMATS } from "@/shared/document/document-formats"
import { validateIsraeliFaxNumber } from "@/shared/phone/validate-israeli-fax-number"

export const sendLayoutCardClass = "space-y-3 rounded-xl border border-border bg-card p-4 sm:p-6"

export function SendLayoutRecipient({
  recipient,
  onRecipientChange,
  disabled = false,
  error,
}: {
  recipient: string
  onRecipientChange: (recipient: string) => void
  disabled?: boolean
  error?: string
}) {
  const [numberTouched, setNumberTouched] = useState(false)
  const numberValidation = validateIsraeliFaxNumber(recipient)
  const invalidNumber = numberTouched && recipient.trim() !== "" && !numberValidation.ok
  const formattedNumber = numberValidation.ok
    ? parsePhoneNumberFromString(numberValidation.normalized)?.formatNational()
    : undefined

  return (
    <section className={sendLayoutCardClass}>
      <label htmlFor="fax-number" className="block font-semibold">
        מספר הפקס של הנמען
      </label>
      <div className="relative">
        <Phone aria-hidden="true" className="pointer-events-none absolute start-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
        <Input
          id="fax-number"
          type="tel"
          dir="ltr"
          autoComplete="tel"
          data-clarity-mask="true"
          placeholder="03-1234567"
          value={recipient}
          onChange={(event) => onRecipientChange(event.currentTarget.value)}
          disabled={disabled}
          onBlur={() => setNumberTouched(true)}
          aria-invalid={Boolean(error) || invalidNumber || undefined}
          aria-describedby="fax-number-help"
          className="h-12 bg-background/35 px-12 text-center font-mono text-base placeholder:text-muted-foreground/45 focus:placeholder:text-transparent"
        />
        {numberValidation.ok && (
          <Check aria-hidden="true" className="pointer-events-none absolute end-4 top-1/2 size-5 -translate-y-1/2 text-brand" />
        )}
      </div>
      <div className="flex items-baseline justify-between gap-3 text-sm text-muted-foreground">
        <p id="fax-number-help" aria-live="polite" className={cn((error || invalidNumber) && "text-destructive")}>
          {error ?? (invalidNumber ? "הזינו מספר פקס ישראלי תקין." : "מספר בישראל")}
          {numberValidation.ok && <span className="sr-only">. המספר תקין.</span>}
        </p>
        {formattedNumber && (
          <bdi dir="ltr" data-clarity-mask="true" className="shrink-0 font-mono">
            {formattedNumber}
          </bdi>
        )}
      </div>
    </section>
  )
}

export function SendLayoutDocument({
  document,
  formats,
  maxFileBytes,
  maxPages,
  message,
  hasError,
  disabled = false,
  onFileSelect,
  onRemove,
  onRetry,
  preview,
}: {
  document: { name: string; size: number } | null
  formats?: readonly string[]
  maxFileBytes: number
  maxPages: number
  message?: string
  hasError?: boolean
  disabled?: boolean
  onFileSelect: (file: File) => void
  onRemove?: () => void
  onRetry?: () => void
  preview?: ReactNode
}) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  return (
    <section
      aria-labelledby="document-heading"
      className={cn(sendLayoutCardClass, dragging && "border-brand ring-2 ring-brand/25")}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return
        event.preventDefault()
        if (disabled) return
        event.dataTransfer.dropEffect = "copy"
        setDragging(true)
      }}
      onDragLeave={(event) => {
        const nextTarget = event.relatedTarget
        if (nextTarget instanceof Node && event.currentTarget.contains(nextTarget)) return
        setDragging(false)
      }}
      onDrop={(event) => {
        event.preventDefault()
        setDragging(false)
        const dropped = event.dataTransfer.files[0]
        if (dropped && !disabled) onFileSelect(dropped)
      }}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="document-heading" className="font-semibold">מסמך או תמונה</h2>
        <span className="text-xs">
          <SupportedFormatsPopover
            formats={formats}
            popupClassName="rounded-[6px] border-border/70 bg-linear-to-b from-card to-background p-3 shadow-md"
          />
        </span>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept={formats?.map((format) => `.${format}`).join(",") ?? ACCEPTED_DOCUMENT_FORMATS.map((format) => `.${format}`).join(",")}
        disabled={disabled}
        hidden
        onChange={(event) => {
          const selected = event.currentTarget.files?.[0]
          if (selected && !disabled) onFileSelect(selected)
          event.currentTarget.value = ""
        }}
      />
      {document ? (
        <div className="space-y-4">
          <div className="flex min-w-0 flex-wrap items-center gap-3 rounded-lg border border-border bg-muted/30 p-3">
            <FileText aria-hidden="true" className="size-5 shrink-0 text-brand" />
            <bdi dir="auto" data-clarity-mask="true" className="min-w-0 flex-1 break-all text-right text-sm font-medium">{document.name}</bdi>
            <bdi dir="ltr" className="text-xs text-muted-foreground">{formatFileSize(document.size)}</bdi>
            <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => fileInput.current?.click()}>החלפה</Button>
            {onRemove && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="הסרת המסמך"
                onClick={onRemove}
              >
                <X aria-hidden="true" />
              </Button>
            )}
          </div>
          {preview}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          disabled={disabled}
          className="flex min-h-40 w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-input bg-muted/30 p-4 text-center transition-colors hover:border-brand hover:bg-brand-subtle/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <Upload aria-hidden="true" className="size-6 text-brand" />
          <span className="flex flex-col gap-1">
            <span className="text-sm font-semibold">בחרו מסמך או תמונה</span>
            <span className="text-xs text-muted-foreground">או גררו לכאן קובץ מהמחשב</span>
          </span>
          <span className="text-xs text-muted-foreground">{formats?.length === 1 && `${formats[0].toUpperCase()} · `}עד {maxPages} עמודים · עד <bdi dir="ltr">{formatFileSize(maxFileBytes)}</bdi></span>
        </button>
      )}
      {message && <p role={hasError ? "alert" : "status"} className={cn("text-sm text-muted-foreground", hasError && "text-destructive")}>{message}</p>}
      {onRetry && <Button type="button" variant="outline" onClick={onRetry}>נסו שוב</Button>}
      {!document && (
        <p className="text-center text-sm text-muted-foreground">
          צריכים לסדר עמודים או לאחד תמונות?{" "}
          <a
            href="https://simplepdf.com/editor"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-brand focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            הכינו את המסמך ב־<bdi dir="ltr">SimplePDF</bdi>
            <ExternalLink aria-hidden="true" className="size-3.5" />
          </a>
        </p>
      )}
    </section>
  )
}
