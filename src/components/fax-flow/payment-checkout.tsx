"use client"

import { useState } from "react"

import { usePayment, type PaymentStartState } from "@/components/fax-flow/use-payment"
import { PaymentStatusMessage } from "@/components/fax-flow/payment-status-message"
import ButtonLiquid from "@/components/shadcn-space/button/button-liquid"
import { Button } from "@/components/ui/button"
import { ViewerDialog, ViewerDialogHeader } from "@/components/ui/viewer-dialog"
import { formatFaxQuote } from "@/lib/format-fax-quote"
import { PAYMENT_STATUS } from "@/shared/session/fax-session-status"
import type { FaxSessionPayment, FaxSessionQuote } from "@/shared/session/fax-session.types"

const CHECKOUT_METHOD = "multi"

type PaymentCheckoutProps = {
  payment: FaxSessionPayment
  quote: FaxSessionQuote | null
  /** Dev previews supply local request state, a local sender, and inert iframe HTML. */
  paymentStart?: PaymentStartState
  onStartPayment?: () => Promise<void>
  previewCheckoutHtml?: string
  /** The live flow records thank-you intent before any payment request starts. */
  onCheckoutOpen?: () => void
}

/** Opens hosted checkout on demand; the session's paid update removes this action. */
export function PaymentCheckout({
  payment,
  quote,
  paymentStart,
  onStartPayment,
  previewCheckoutHtml,
  onCheckoutOpen,
}: PaymentCheckoutProps) {
  const [isOpen, setIsOpen] = useState(false)
  const checkout = payment[CHECKOUT_METHOD]
  const request = usePayment(payment, CHECKOUT_METHOD)
  const requestState = paymentStart ?? request.state
  const startPayment = onStartPayment ?? request.start
  const checkoutUrl = checkout?.status === PAYMENT_STATUS.pending ? checkout.checkoutUrl : null
  const error = requestState.status === "error"
    ? requestState.message
    : checkout?.status === PAYMENT_STATUS.failed
      ? "התשלום לא הושלם. אפשר לנסות שוב."
      : null
  const isStarting = requestState.status === "starting" || checkout?.status === PAYMENT_STATUS.initiated

  function handleOpenChange(open: boolean) {
    setIsOpen(open)
    // The payment hook reuses a pending sale. Closing the viewer leaves sale
    // creation running; a later URL update cannot reopen a dismissed dialog.
    if (open) {
      onCheckoutOpen?.()
      void startPayment()
    }
  }

  return (
    <ViewerDialog
      open={isOpen}
      onOpenChange={handleOpenChange}
      trigger={
        <ButtonLiquid disabled={!quote}>
          לתשלום <bdi dir="ltr">{formatFaxQuote(quote)}</bdi>
        </ButtonLiquid>
      }
    >
      <ViewerDialogHeader
        title="תשלום מאובטח"
        description={<>בתשלום ב־<bdi dir="ltr">bit</bdi> או בכרטיס אשראי אפשר להשאיר את פרטי האורח כפי שהם</>}
        wrapDescription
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
