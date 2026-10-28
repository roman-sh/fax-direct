"use client"

import { useState } from "react"
import { CreditCard } from "lucide-react"

import { usePayment, type PaymentStartState } from "@/components/fax-flow/use-payment"
import { PaymentStatusMessage } from "@/components/fax-flow/payment-status-message"
import { Button } from "@/components/ui/button"
import { ViewerDialog, ViewerDialogHeader } from "@/components/ui/viewer-dialog"
import { formatFaxQuote } from "@/lib/format-fax-quote"
import { PAYMENT_STATUS } from "@/shared/session/fax-session-status"
import type { FaxSessionPayment, FaxSessionQuote } from "@/shared/session/fax-session.types"

type PaymentCheckoutProps = {
  payment: FaxSessionPayment | null
  quote: FaxSessionQuote | null
  /** Dev previews supply local request state, a local sender, and inert iframe HTML. */
  paymentStart?: PaymentStartState
  onStartPayment?: () => Promise<void>
  previewCheckoutHtml?: string
}

/** Opens hosted checkout on demand; the session's paid update removes this action. */
export function PaymentCheckout({
  payment,
  quote,
  paymentStart,
  onStartPayment,
  previewCheckoutHtml,
}: PaymentCheckoutProps) {
  const [isOpen, setIsOpen] = useState(false)
  const request = usePayment(payment)
  const requestState = paymentStart ?? request.state
  const startPayment = onStartPayment ?? request.start
  const checkoutUrl = payment?.status === PAYMENT_STATUS.pending ? payment.checkoutUrl : null
  const error = requestState.status === "error"
    ? requestState.message
    : payment?.status === PAYMENT_STATUS.failed
      ? "התשלום לא הושלם. אפשר לנסות שוב."
      : null
  const isStarting = requestState.status === "starting" || payment?.status === PAYMENT_STATUS.initiated

  function handleOpenChange(open: boolean) {
    setIsOpen(open)
    // The payment hook reuses a pending sale. Closing the viewer leaves sale
    // creation running; a later URL update cannot reopen a dismissed dialog.
    if (open) void startPayment()
  }

  return (
    <ViewerDialog
      open={isOpen}
      onOpenChange={handleOpenChange}
      trigger={
        <Button type="button" size="lg" disabled={!quote} className="h-11 gap-2">
          <CreditCard data-icon="inline-start" />
          לתשלום <bdi dir="ltr">{formatFaxQuote(quote)}</bdi>
        </Button>
      }
    >
      <ViewerDialogHeader
        title="תשלום מאובטח"
        description={<>תשלום עבור הפקס שנמסר · <bdi dir="ltr">{formatFaxQuote(quote)}</bdi></>}
        externalUrl={checkoutUrl ?? undefined}
        onOpenInNewTab={() => setIsOpen(false)}
        closeLabel="סגירת חלון התשלום"
      />
      <div className="min-h-0 flex-1 bg-white">
        {checkoutUrl ? (
          <iframe
            src={checkoutUrl}
            srcDoc={previewCheckoutHtml}
            title="תשלום מאובטח באמצעות PayMe"
            allow="payment"
            data-clarity-mask="true"
            className="block h-full w-full border-0 bg-white"
          />
        ) : error && (requestState.status === "error" || !isStarting) ? (
          <PaymentStatusMessage message={error} isError>
            <Button type="button" onClick={() => void startPayment()}>נסו שוב</Button>
          </PaymentStatusMessage>
        ) : (
          <PaymentStatusMessage message="מכינים את התשלום…" />
        )}
      </div>
    </ViewerDialog>
  )
}
