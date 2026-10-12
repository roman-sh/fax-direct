import { ArrowRight, Send } from "lucide-react"

import { BitPayment } from "@/components/fax-flow/bit-payment"
import { CardHeading } from "@/components/fax-flow/flow-card"
import { PaymentSummary } from "@/components/fax-flow/payment-summary"
import type { PaymentStartState } from "@/components/fax-flow/use-payment"
import { Button } from "@/components/ui/button"
import { CardContent } from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"
import type {
  FaxSessionPayment,
  FaxSessionQuote,
} from "@/shared/session/fax-session.types"
import { PAYMENT_STATUS } from "@/shared/session/fax-session-status"

type PaymentStepProps = {
  fileSummary: string
  recipientSummary: string
  pageCount: number | null
  /** Public sample for /dev/cards; the real flow leaves this unset. */
  previewPdfUrl?: string
  payment: FaxSessionPayment | null
  paymentStart: PaymentStartState
  quote: FaxSessionQuote | null
  /** Paid sessions edited after a failed delivery send again without charging. */
  isResend: boolean
  isSending: boolean
  sendError: string | null
  onBack: () => void
  onStartPayment: () => void
  onSend: () => void
}

/** Composes the country-neutral summary with the current market's checkout. */
export function PaymentStep({
  fileSummary,
  recipientSummary,
  pageCount,
  previewPdfUrl,
  payment,
  paymentStart,
  quote,
  isResend,
  isSending,
  sendError,
  onBack,
  onStartPayment,
  onSend,
}: PaymentStepProps) {
  const isInitiated = payment?.status === PAYMENT_STATUS.initiated
  const isStarting = paymentStart.status === "starting"
  const isPending = payment?.status === PAYMENT_STATUS.pending
  const isPaid = payment?.status === PAYMENT_STATUS.paid
  const isFailed = payment?.status === PAYMENT_STATUS.failed
  const checkoutUrl = isPending ? payment.checkoutUrl : null
  const isWaiting = isStarting || isInitiated || (isPending && !checkoutUrl)
  const paymentError =
    paymentStart.status === "error" ? paymentStart.message : null

  return (
    <>
      <CardHeading
        title={isResend ? "אישור ושליחה חוזרת" : "אישור ותשלום"}
        description={
          isResend
            ? "בדקו את הפרטים לפני שליחה חוזרת. אין צורך בתשלום נוסף."
            : "בדקו את פרטי השליחה והשלימו את התשלום בביט."
        }
      />
      <CardContent className="@container/payment flex min-h-0 flex-1 flex-col gap-3 p-4 sm:p-5">
        <div
          className={cn(
            "grid items-stretch gap-4",
            !isResend &&
              "mx-auto w-full max-w-80 @[42rem]/payment:max-w-none @[42rem]/payment:grid-cols-[minmax(0,1fr)_20rem] @[42rem]/payment:gap-x-6 @[42rem]/payment:gap-y-3"
          )}
        >
          <PaymentSummary
            fileSummary={fileSummary}
            recipientSummary={recipientSummary}
            pageCount={pageCount}
            previewPdfUrl={previewPdfUrl}
            quote={quote}
            isPaid={isPaid || isResend}
          />
          {!isResend ? (
            <BitPayment
              checkoutUrl={checkoutUrl}
              isPaid={isPaid}
              isFailed={isFailed}
              error={paymentError}
              canRetry={!!quote && !isWaiting}
              onRetry={onStartPayment}
            />
          ) : null}
        </div>

        <div className="mt-auto flex items-end justify-between gap-4">
          <Button
            type="button"
            variant="ghost"
            disabled={isWaiting || isSending}
            onClick={onBack}
          >
            <ArrowRight data-icon="inline-start" />
            חזרה
          </Button>
          {isResend ? (
            <div className="flex flex-col items-center gap-2">
              <Button
                type="button"
                size="lg"
                disabled={isSending}
                onClick={onSend}
                className="min-w-40"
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
                <p
                  role="alert"
                  className="max-w-64 text-center text-sm text-destructive"
                >
                  {sendError}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </CardContent>
    </>
  )
}
