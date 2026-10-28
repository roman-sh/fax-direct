"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import { PAYMENT_STATUS } from "@/shared/session/fax-session-status"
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
 * @returns Checkout-creation state and actions; existing sales are reused.
 */
export function usePayment(payment: FaxSessionPayment | null) {
  const [state, setState] =
    useState<PaymentStartState>({ status: "idle" })
  const isRequestRunning = useRef(false)
  const paymentAtStart = useRef<FaxSessionPayment | null>(null)

  const reset = useCallback(() => {
    isRequestRunning.current = false
    setState({ status: "idle" })
  }, [])

  useEffect(() => {
    if (state.status !== "starting") return

    if (
      payment?.status === PAYMENT_STATUS.paid ||
      (payment?.status === PAYMENT_STATUS.pending && payment.checkoutUrl)
    ) {
      setState({ status: "idle" })
    } else if (
      payment?.status === PAYMENT_STATUS.failed &&
      payment !== paymentAtStart.current
    ) {
      // A retry's old failure snapshot must not stop the new checkout request.
      setState({
        status: "error",
        message: "לא הצלחנו לפתוח את התשלום. נסו שוב.",
      })
    }
  }, [payment, state.status])

  const start = useCallback(async (): Promise<void> => {
    if (
      isRequestRunning.current ||
      state.status === "starting" ||
      payment?.status === PAYMENT_STATUS.paid
    ) {
      return
    }

    // Reuse the current sale instead of creating another payment attempt.
    if (payment?.status === PAYMENT_STATUS.pending && payment.checkoutUrl) {
      reset()
      return
    }

    // Claim synchronously so rapid repeated clicks cannot send another request.
    isRequestRunning.current = true
    paymentAtStart.current = payment
    setState({ status: "starting" })

    try {
      const response = await fetch("/api/session/payment", {
        method: "POST",
      })

      if (!response.ok) {
        const result = (await response.json()) as ErrorResponse

        throw new Error(
          result.message
            ? result.message
            : "לא הצלחנו לפתוח את התשלום. נסו שוב."
        )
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
  }, [payment, reset, state.status])

  return {
    reset,
    start,
    state,
  }
}
