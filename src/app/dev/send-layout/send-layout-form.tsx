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
  const [readyFile, setReadyFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState("")
  const canSend = validateIsraeliFaxNumber(recipient).ok && file !== null && readyFile === file && !fileError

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
    setReadyFile(null)
    setFile(nextFile)
  }

  return (
    <div className="space-y-5">
      <SendLayoutRecipient recipient={recipient} onRecipientChange={setRecipient} />
      <SendLayoutDocument
        document={file ? { name: file.name, size: file.size } : null}
        formats={["pdf"]}
        maxFileBytes={maxFileBytes}
        maxPages={maxPages}
        message={fileError}
        hasError={Boolean(fileError)}
        onFileSelect={selectFile}
        onRemove={file ? () => {
          setFile(null)
          setReadyFile(null)
          setFileError("")
        } : undefined}
        preview={file ? <InlinePdfPreview file={file} maxPages={maxPages} onReady={setReadyFile} /> : undefined}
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
