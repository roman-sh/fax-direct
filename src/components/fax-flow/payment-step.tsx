import { ArrowRight, Lock, Send } from "lucide-react"

import { CardHeading } from "@/components/fax-flow/flow-card"
import { PaymentSummary } from "@/components/fax-flow/payment-summary"
import type { PaymentStartState } from "@/components/fax-flow/use-payment"
import { Button } from "@/components/ui/button"
import { CardContent } from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"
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
  /** UI previews omit this handler so they cannot create a real checkout. */
  onStartPayment?: () => void
  onSend: () => void
}

/** Presents the summary and payment action without embedding provider checkout. */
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
  const isPaid = payment?.status === PAYMENT_STATUS.paid
  const isFailed = payment?.status === PAYMENT_STATUS.failed
  const isWaiting = isStarting || isInitiated
  const paymentError =
    paymentStart.status === "error"
      ? paymentStart.message
      : isFailed && !isWaiting
        ? "לא הצלחנו לפתוח את התשלום. נסו שוב."
        : null

  return (
    <>
      <CardHeading
        title={isResend ? "אישור ושליחה חוזרת" : "אישור ותשלום"}
        description={
          isResend
            ? "בדקו את הפרטים לפני שליחה חוזרת. אין צורך בתשלום נוסף."
            : "בדקו את פרטי השליחה לפני התשלום."
        }
      />
      <CardContent className="flex min-h-0 flex-1 flex-col gap-5 p-7">
        <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center">
          <PaymentSummary
            fileSummary={fileSummary}
            recipientSummary={recipientSummary}
            pageCount={pageCount}
            previewPdfUrl={previewPdfUrl}
            quote={quote}
            isPaid={isPaid || isResend}
          />
        </div>

        <div className="mt-auto flex flex-wrap items-start justify-between gap-4">
          <Button
            type="button"
            variant="ghost"
            size="lg"
            disabled={isWaiting || isSending}
            onClick={onBack}
            className="h-11"
          >
            <ArrowRight data-icon="inline-start" />
            חזרה
          </Button>
          {isResend ? (
            <div className="ms-auto flex max-w-full flex-col items-center gap-2">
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
          ) : !isPaid ? (
            <div className="ms-auto flex min-w-0 max-w-full flex-col items-center gap-2">
              <Button
                type="button"
                size="lg"
                disabled={!quote || isWaiting}
                onClick={onStartPayment}
                className="h-11 min-w-40"
              >
                {isWaiting ? (
                  <>
                    <Spinner data-icon="inline-start" />
                    פותחים תשלום…
                  </>
                ) : (
                  <>
                    תשלום ושליחה
                    <Send data-icon="inline-end" />
                  </>
                )}
              </Button>
              <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
                <Lock className="size-3" aria-hidden="true" />
                תשלום מאובטח באמצעות PayMe
              </p>
              {paymentError ? (
                <p
                  role="alert"
                  className="max-w-64 text-center text-sm text-destructive"
                >
                  {paymentError}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </CardContent>
    </>
  )
}
