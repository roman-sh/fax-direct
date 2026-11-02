"use client"

import { ArrowRight } from "lucide-react"

import { CardHeading } from "@/components/fax-flow/flow-card"
import { PaymentSummary } from "@/components/fax-flow/payment-summary"
import { SendConfirmation } from "@/components/fax-flow/send-confirmation"
import { Button } from "@/components/ui/button"
import { CardContent } from "@/components/ui/card"
import type { FaxSessionQuote } from "@/shared/session/fax-session.types"

type SendFirstStepProps = {
  fileSummary: string
  recipientSummary: string
  pageCount: number | null
  previewPdfUrl?: string
  quote: FaxSessionQuote | null
  isSending: boolean
  sendError: string | null
  onBack: () => void
  onSend: () => void
}

/** Requires acknowledgment of the quoted price before starting an unpaid fax. */
export function SendFirstStep({
  fileSummary,
  recipientSummary,
  pageCount,
  previewPdfUrl,
  quote,
  isSending,
  sendError,
  onBack,
  onSend,
}: SendFirstStepProps) {
  return (
    <>
      <CardHeading
        title="אישור ושליחה"
        description="בדקו את פרטי הפקס לפני השליחה."
      />
      <CardContent className="flex min-h-0 flex-1 flex-col gap-5 p-7">
        <div className="@container/send-first flex w-full flex-1 flex-col justify-center">
          <div className="mx-auto grid w-full max-w-xl gap-5 @[42rem]/send-first:max-w-none @[42rem]/send-first:grid-cols-[minmax(0,1fr)_320px]">
            <PaymentSummary
              fileSummary={fileSummary}
              recipientSummary={recipientSummary}
              pageCount={pageCount}
              previewPdfUrl={previewPdfUrl}
              quote={quote}
              isPaid={false}
            />
            <SendConfirmation quote={quote} isSending={isSending} sendError={sendError} onSend={onSend} />
          </div>
        </div>
        <div className="mt-auto">
          <Button type="button" variant="ghost" size="lg" disabled={isSending} onClick={onBack} className="h-11">
            <ArrowRight data-icon="inline-start" />
            חזרה
          </Button>
        </div>
      </CardContent>
    </>
  )
}
