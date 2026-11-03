"use client"

import { useCallback, useEffect, useState } from "react"

import { expectPaymentThankYou, paymentThankYouKey, takePaymentThankYou } from "@/components/fax-flow/payment-thank-you-storage"
import { PAYMENT_STATUS, type FaxPaymentStatus } from "@/shared/session/fax-session-status"

/** Observe the same session status used by the paid stamp, not redirects. */
export function usePaymentThankYou(documentKey: string | null, status: FaxPaymentStatus | null) {
  const [openFor, setOpenFor] = useState<string | null>(null)

  const expectPayment = useCallback(() => {
    if (documentKey && status !== PAYMENT_STATUS.paid) expectPaymentThankYou(documentKey)
  }, [documentKey, status])

  useEffect(() => {
    if (!documentKey || status !== PAYMENT_STATUS.paid) {
      setOpenFor(null)
      return
    }
    // Preserve an open popup during StrictMode's effect replay, including the
    // synchronous fallback on browsers without Web Locks.
    setOpenFor((current) => current === documentKey ? current : null)

    let active = true
    const key = paymentThankYouKey(documentKey)
    const claim = () => {
      // A hidden original tab must leave the popup for the visible return tab.
      // This also guards asynchronous lock callbacks after unmount/StrictMode.
      if (!active || document.visibilityState === "hidden") return
      if (takePaymentThankYou(documentKey)) setOpenFor(documentKey)
    }
    const check = () => {
      if (!active || document.visibilityState === "hidden") return
      if (navigator.locks?.request) {
        void navigator.locks.request(key, claim).catch(claim)
      } else {
        // Storage still deduplicates refreshes; older browsers lack cross-tab
        // locking, so simultaneous claims there are best-effort only.
        claim()
      }
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key === key) check()
    }
    check()
    document.addEventListener("visibilitychange", check)
    window.addEventListener("storage", onStorage)
    return () => {
      active = false
      document.removeEventListener("visibilitychange", check)
      window.removeEventListener("storage", onStorage)
    }
  }, [documentKey, status])

  const onOpenChange = useCallback((open: boolean) => {
    if (!open) setOpenFor(null)
  }, [])

  return {
    expectPayment,
    open: status === PAYMENT_STATUS.paid && documentKey !== null && openFor === documentKey,
    onOpenChange,
  }
}
