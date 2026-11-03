/** UI acknowledgment only: these flags never establish whether a payment is paid. */
export const PAYMENT_THANK_YOU_PREFIX = "fax-direct:payment-thank-you:v1:"

export type ThankYouStorage = Pick<Storage, "getItem" | "setItem">

// Fall back to tab memory if browser storage is disabled. Reloading then loses
// the intent (and skips the popup), rather than risking a repeated thank-you.
const memory = new Map<string, string>()
let storageUnavailable = false
export const paymentThankYouStorage: ThankYouStorage = {
  getItem(key) {
    if (!storageUnavailable) {
      try { return window.localStorage.getItem(key) } catch { storageUnavailable = true }
    }
    return memory.get(key) ?? null
  },
  setItem(key, value) {
    memory.set(key, value)
    if (!storageUnavailable) {
      try { window.localStorage.setItem(key, value) } catch { storageUnavailable = true }
    }
  },
}

/** A fax session has one payment; its unique document key survives redirects. */
export function paymentThankYouKey(documentKey: string) {
  return `${PAYMENT_THANK_YOU_PREFIX}${documentKey}`
}

export function expectPaymentThankYou(documentKey: string, storage: ThankYouStorage = paymentThankYouStorage) {
  const key = paymentThankYouKey(documentKey)
  // A stale unpaid tab must not rearm a thank-you already shown elsewhere.
  if (storage.getItem(key) !== "shown") storage.setItem(key, "awaiting")
}

/** Called under a browser lock when available so two tabs cannot claim it. */
export function takePaymentThankYou(documentKey: string, storage: ThankYouStorage = paymentThankYouStorage) {
  const key = paymentThankYouKey(documentKey)
  if (storage.getItem(key) !== "awaiting") return false
  storage.setItem(key, "shown")
  return true
}
