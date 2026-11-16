"use client"

import { useState } from "react"

import marketConfig from "../../../../config/market.il.json"
import { formatFileSize } from "@/components/fax-flow/document-summary"
import { InlinePdfPreview } from "@/components/fax-flow/inline-pdf-preview"
import { SendLayoutDocument, SendLayoutRecipient, sendLayoutCardClass } from "@/components/fax-flow/send-layout-fields"
import { SendLayoutPayment } from "@/components/fax-flow/send-layout-payment"
import { validateIsraeliFaxNumber } from "@/shared/phone/validate-israeli-fax-number"
import type { FaxSessionQuote } from "@/shared/session/fax-session.types"

import { TransmissionPreview } from "./transmission-preview"

const { maxFileBytes, maxPages } = marketConfig.fax
const pdfTypes = ["application/pdf", "application/x-pdf"]
const quote: FaxSessionQuote = { amount: marketConfig.price.amount, currency: "ILS" }

export function SendLayoutForm() {
  const [recipient, setRecipient] = useState("")
  const [file, setFile] = useState<File | null>(null)
  const [readyDocument, setReadyDocument] = useState<{ file: File; pageCount: number } | null>(null)
  const [fileError, setFileError] = useState("")
  const [isTransmitting, setIsTransmitting] = useState(false)
  const pageCount = readyDocument?.file === file ? readyDocument.pageCount : undefined
  const numberValidation = validateIsraeliFaxNumber(recipient)
  const canSend = numberValidation.ok && pageCount !== undefined && !fileError

  function selectFile(nextFile: File) {
    if (!pdfTypes.includes(nextFile.type) && !/\.pdf$/i.test(nextFile.name)) {
      setFileError("בחרו קובץ PDF.")
      return
    }
    if (nextFile.size > maxFileBytes) {
      setFileError(`גודל הקובץ המרבי הוא ${formatFileSize(maxFileBytes)}.`)
      return
    }
    setFileError("")
    setReadyDocument(null)
    setFile(nextFile)
  }

  function resetPreview() {
    setIsTransmitting(false)
    setRecipient("")
    setFile(null)
    setReadyDocument(null)
  }

  if (isTransmitting && file && pageCount !== undefined && numberValidation.ok) {
    return (
      <TransmissionPreview
        recipient={{ e164: numberValidation.normalized, displayValue: recipient }}
        document={{
          status: "ready", format: "pdf", objectKey: file.name,
          originalName: file.name, sizeBytes: file.size, pageCount,
        }}
        quote={quote}
        onStartNewFax={resetPreview}
      />
    )
  }

  return (
    <div className="space-y-5">
      <SendLayoutRecipient recipient={recipient} onRecipientChange={setRecipient} />
      <SendLayoutDocument
        document={file ? { name: file.name, size: file.size, pageCount } : null}
        formats={["pdf"]}
        maxFileBytes={maxFileBytes}
        maxPages={maxPages}
        message={fileError}
        hasError={Boolean(fileError)}
        onFileSelect={selectFile}
        onRemove={file ? () => {
          setFile(null)
          setReadyDocument(null)
          setFileError("")
        } : undefined}
        preview={file ? <InlinePdfPreview file={file} maxPages={maxPages} onReady={setReadyDocument} /> : undefined}
      />
      <section aria-label="תשלום ושליחה" className={sendLayoutCardClass}>
        <SendLayoutPayment
          key={canSend ? "ready" : "incomplete"}
          allowPayAfterDelivery={marketConfig.payment.allowPayAfterDelivery}
          canSend={canSend}
          quote={quote}
          onPreviewSend={() => { if (canSend) setIsTransmitting(true) }}
        />
      </section>
    </div>
  )
}
