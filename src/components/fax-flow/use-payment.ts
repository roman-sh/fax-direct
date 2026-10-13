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
 * Starts checkout on click and redirects when the session publishes its URL.
 *
 * @param payment - Authoritative payment snapshot received through WebSocket.
 * @returns Request state and actions; restored checkouts never auto-redirect.
 */
export function usePayment(payment: FaxSessionPayment | null) {
  const [state, setState] =
    useState<PaymentStartState>({ status: "idle" })
  const isRequestRunning = useRef(false)
  const isRedirecting = useRef(false)
  const paymentAtStart = useRef<FaxSessionPayment | null>(null)
  const [isCheckoutRequested, setIsCheckoutRequested] = useState(false)

  const reset = useCallback(() => {
    isRequestRunning.current = false
    isRedirecting.current = false
    setIsCheckoutRequested(false)
    setState({ status: "idle" })
  }, [])

  const redirectToCheckout = useCallback((url: string) => {
    // Navigation may take time; keep the button busy until this page is left.
    isRedirecting.current = true
    setIsCheckoutRequested(false)
    setState({ status: "starting" })
    window.location.assign(url)
  }, [])

  useEffect(() => {
    function handlePageShow(event: PageTransitionEvent) {
      // Back may restore the frozen page with its old loading state.
      if (event.persisted) reset()
    }

    window.addEventListener("pageshow", handlePageShow)
    return () => window.removeEventListener("pageshow", handlePageShow)
  }, [reset])

  useEffect(() => {
    // Redirect only for this tab's explicit click, never a reload or return.
    if (!isCheckoutRequested) return

    if (payment?.status === PAYMENT_STATUS.paid) {
      reset()
    } else if (
      payment?.status === PAYMENT_STATUS.pending &&
      payment.checkoutUrl
    ) {
      redirectToCheckout(payment.checkoutUrl)
    } else if (
      payment?.status === PAYMENT_STATUS.failed &&
      payment !== paymentAtStart.current
    ) {
      // A retry's old failure snapshot must not stop the new checkout request.
      setIsCheckoutRequested(false)
      setState({
        status: "error",
        message: "לא הצלחנו לפתוח את התשלום. נסו שוב.",
      })
    }
  }, [isCheckoutRequested, payment, redirectToCheckout, reset])

  const start = useCallback(async (): Promise<void> => {
    if (
      isRequestRunning.current ||
      isRedirecting.current ||
      payment?.status === PAYMENT_STATUS.paid
    ) {
      return
    }

    // Reuse the current sale instead of creating another payment attempt.
    if (payment?.status === PAYMENT_STATUS.pending && payment.checkoutUrl) {
      redirectToCheckout(payment.checkoutUrl)
      return
    }

    // Claim synchronously so rapid repeated clicks cannot send another request.
    isRequestRunning.current = true
    paymentAtStart.current = payment
    setIsCheckoutRequested(true)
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
      // Leaving the page may abort an outstanding request after checkout opens.
      if (isRedirecting.current) return
      setIsCheckoutRequested(false)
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
  }, [payment, redirectToCheckout])

  return {
    reset,
    start,
    state,
  }
}
