"use client"

import { DocumentDetails } from "@/components/fax-flow/document-details"
import { DocumentPreview } from "@/components/fax-flow/document-preview"
import { formatFaxQuote } from "@/lib/format-fax-quote"
import type { FaxSessionQuote } from "@/shared/session/fax-session.types"

type PaymentSummaryProps = {
  fileSummary: string
  recipientSummary: string
  pageCount: number | null
  quote: FaxSessionQuote | null
  isPaid: boolean
  /** Public sample for UI examples; normal sessions request their prepared PDF. */
  previewPdfUrl?: string
}

/**
 * Displays delivery details independently of the market's payment method.
 *
 * @param props - Document, recipient, page count, quote, settled-payment state
 * and optional public PDF for UI examples.
 * @returns Shared icon rows, a working preview modal and a payment line;
 * paid sessions show `שולם` instead of another price.
 */
export function PaymentSummary({
  fileSummary,
  recipientSummary,
  pageCount,
  quote,
  isPaid,
  previewPdfUrl,
}: PaymentSummaryProps) {
  return (
    <section
      aria-label="פרטי השליחה"
      className="flex min-w-0 flex-col gap-4 rounded-2xl bg-muted/30 p-4 sm:p-5"
    >
      <DocumentDetails
        fileSummary={fileSummary}
        recipientSummary={recipientSummary}
        pageDetails={
          pageCount !== null ? (
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 leading-6">
              <span className="whitespace-nowrap tabular-nums">
                {pageCount === 1 ? "עמוד אחד" : `${pageCount} עמודים`}
              </span>
              <span aria-hidden="true" className="text-muted-foreground">·</span>
              <DocumentPreview
                documentName={fileSummary}
                previewPdfUrl={previewPdfUrl}
              />
            </div>
          ) : null
        }
      />
      <div className="mt-auto border-t border-border pt-3 ps-8">
        {isPaid ? (
          <p className="text-sm font-semibold text-success">שולם</p>
        ) : (
          <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <bdi dir="ltr" className="text-xl font-bold tabular-nums">
              {formatFaxQuote(quote)}
            </bdi>
            <span aria-hidden="true" className="text-muted-foreground">·</span>
            <span className="text-sm text-muted-foreground">תשלום חד־פעמי</span>
          </p>
        )}
      </div>
    </section>
  )
}
