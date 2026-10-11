"use client"

import { useCallback, useRef, useState } from "react"

export type PaymentStartState =
  | { status: "idle" }
  | { status: "starting" }
  | { status: "error"; message: string }

type ErrorResponse = {
  message?: string
}

/** Starts server-owned payment while WebSocket snapshots carry its result. */
export function usePayment() {
  const [state, setState] =
    useState<PaymentStartState>({ status: "idle" })
  const isRequestRunning = useRef(false)

  const start = useCallback(async (): Promise<void> => {
    // Automatic opening and a repeated click may share one render's state.
    // Claim the request synchronously, before React publishes `starting`.
    if (isRequestRunning.current) return
    isRequestRunning.current = true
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
  }, [])

  const reset = useCallback(() => {
    setState({ status: "idle" })
  }, [])

  return {
    reset,
    start,
    state,
  }
}
