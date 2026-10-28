"use client"

import { useEffect } from "react"

import { PaymentStatusMessage } from "@/components/fax-flow/payment-status-message"

/**
 * Keeps PayMe's browser return useful in both checkout contexts.
 *
 * A desktop checkout returns inside its iframe, where the existing session
 * WebSocket will remove this view once the webhook-driven Workflow marks paid.
 * Bit may instead open the return URL as a top-level mobile tab; that tab goes
 * back to the homepage and resumes the same cookie-backed session.
 */
export function PaymentReturn() {
  useEffect(() => {
    if (window.self === window.top) {
      window.location.replace("/")
    }
  }, [])

  return (
    <main className="h-dvh bg-white">
      <PaymentStatusMessage message="מאשרים את התשלום…" />
    </main>
  )
}
