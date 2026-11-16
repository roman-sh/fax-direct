"use client"

import { useState } from "react"

import marketConfig from "../../../../config/market.il.json"
import { InlinePdfPreview } from "@/components/fax-flow/inline-pdf-preview"
import { SendLayoutDocument, SendLayoutRecipient, sendLayoutCardClass } from "@/components/fax-flow/send-layout-fields"
import { SendLayoutPayment } from "@/components/fax-flow/send-layout-payment"
import { formatFileSize } from "@/components/fax-flow/document-summary"
import { validateIsraeliFaxNumber } from "@/shared/phone/validate-israeli-fax-number"

const { maxFileBytes, maxPages } = marketConfig.fax
const pdfTypes = ["application/pdf", "application/x-pdf"]

export function SendLayoutForm() {
  const [recipient, setRecipient] = useState("")
  const [file, setFile] = useState<File | null>(null)
  const [readyDocument, setReadyDocument] = useState<{ file: File; pageCount: number } | null>(null)
  const [fileError, setFileError] = useState("")
  const pageCount = readyDocument?.file === file ? readyDocument.pageCount : undefined
  const canSend = validateIsraeliFaxNumber(recipient).ok && pageCount !== undefined && !fileError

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
          quote={{ amount: marketConfig.price.amount, currency: "ILS" }}
        />
      </section>
    </div>
  )
}
