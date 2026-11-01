"use client"

import { useId, useState } from "react"
import { ArrowRight, Send } from "lucide-react"

import { CardHeading } from "@/components/fax-flow/flow-card"
import { PaymentSummary } from "@/components/fax-flow/payment-summary"
import { PaymentMethodBadges } from "@/components/payment-method-badges"
import { Button } from "@/components/ui/button"
import { CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"
import { formatFaxQuote } from "@/lib/format-fax-quote"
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
  const acknowledgmentId = useId()
  const explanationId = useId()
  const headingId = useId()
  const [acknowledged, setAcknowledged] = useState(false)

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
            <section
              aria-labelledby={headingId}
              className="flex flex-col justify-center gap-4 rounded-2xl border border-border p-4 sm:p-5"
            >
              <div className="flex flex-col gap-2">
                <h3 id={headingId} className="text-base font-semibold">
                  תשלום לאחר המסירה
                </h3>
                <p id={explanationId} className="text-sm leading-6 text-muted-foreground">
                  הפקס יישלח כעת. לאחר מסירה מוצלחת יש להשלים את התשלום.
                  אם הפקס לא יימסר, לא יידרש תשלום.
                </p>
                <PaymentMethodBadges includeCreditCard />
              </div>
              <div className="flex items-start gap-2">
                <Checkbox
                  id={acknowledgmentId}
                  checked={acknowledged}
                  onCheckedChange={setAcknowledged}
                  disabled={!quote || isSending}
                  aria-describedby={explanationId}
                  className="mt-1"
                />
                <div className="grid min-w-0 flex-1 gap-4">
                  <Label htmlFor={acknowledgmentId} className="block cursor-pointer leading-6">
                    ברור לי שלאחר המסירה עליי לשלם{" "}
                    <bdi dir="ltr" className="whitespace-nowrap tabular-nums">{formatFaxQuote(quote)}</bdi>.
                  </Label>
                  <Button
                    type="button"
                    size="lg"
                    disabled={!quote || !acknowledged || isSending}
                    aria-busy={isSending}
                    onClick={onSend}
                    className="h-11 w-fit max-w-full"
                  >
                    {isSending ? (
                      <>
                        <Spinner data-icon="inline-start" />
                        שולחים…
                      </>
                    ) : (
                      <>
                        שליחת הפקס
                        <Send data-icon="inline-end" />
                      </>
                    )}
                  </Button>
                  {sendError ? (
                    <p role="alert" className="text-sm text-destructive">{sendError}</p>
                  ) : null}
                </div>
              </div>
            </section>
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
