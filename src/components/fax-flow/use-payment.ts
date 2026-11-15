"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import type { PaymentMethod } from "@/shared/payment/payment-method"
import { PAYMENT_STATUS, type FaxPaymentStatus } from "@/shared/session/fax-session-status"
import type { FaxSessionPayment } from "@/shared/session/fax-session.types"

export type PaymentStartState =
  | { status: "idle" }
  | { status: "starting" }
  | { status: "error"; message: string }

type ErrorResponse = {
  message?: string
}

/**
 * Creates hosted checkout on click; the viewer uses the URL published by the session.
 *
 * @param payment - Authoritative payment snapshot received through WebSocket.
 * @param method - Payment method requested by the checkout UI.
 * @returns Checkout-creation state and actions; existing sales are reused.
 */
export function usePayment(payment: FaxSessionPayment, method: PaymentMethod) {
  const { isPaid } = payment
  const checkoutStatus = payment[method]?.status
  const [state, setState] =
    useState<PaymentStartState>({ status: "idle" })
  const isRequestRunning = useRef(false)
  const checkoutStatusAtStart = useRef<FaxPaymentStatus | undefined>(undefined)

  const reset = useCallback(() => {
    isRequestRunning.current = false
    setState({ status: "idle" })
  }, [])

  useEffect(() => {
    if (state.status !== "starting") return

    if (isPaid || checkoutStatus === PAYMENT_STATUS.pending) {
      setState({ status: "idle" })
    } else if (
      checkoutStatus === PAYMENT_STATUS.failed &&
      checkoutStatusAtStart.current !== PAYMENT_STATUS.failed
    ) {
      // Only a failure for this method can end the wait for checkout creation.
      setState({
        status: "error",
        message: "לא הצלחנו לפתוח את התשלום. נסו שוב.",
      })
    }
  }, [checkoutStatus, isPaid, state.status])

  const start = useCallback(async (): Promise<void> => {
    if (
      isRequestRunning.current ||
      state.status === "starting" ||
      isPaid
    ) {
      return
    }

    // Reuse the current sale instead of creating another payment attempt.
    if (checkoutStatus === PAYMENT_STATUS.pending) {
      reset()
      return
    }

    // Claim synchronously so rapid repeated clicks cannot send another request.
    isRequestRunning.current = true
    checkoutStatusAtStart.current = checkoutStatus
    setState({ status: "starting" })

    try {
      const response = await fetch("/api/session/payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ method }),
      })

      if (!response.ok) {
        const result = (await response.json()) as ErrorResponse

        throw new Error(
          result.message
            ? result.message
            : "לא הצלחנו לפתוח את התשלום. נסו שוב."
        )
      }

      // The backend reuses the same workflow ID. It can accept a repeat
      // request for a failed workflow without publishing another snapshot.
      if (checkoutStatus === PAYMENT_STATUS.failed) {
        setState({ status: "idle" })
      }
    } catch (error) {
      setState({
        status: "error",
        message:
          error instanceof Error
            ? error.message
            : "לא הצלחנו לפתוח את התשלום. נסו שוב.",
      })
    } finally {
      isRequestRunning.current = false
    }
  }, [checkoutStatus, isPaid, method, reset, state.status])

  return {
    reset,
    start,
    state,
  }
}
