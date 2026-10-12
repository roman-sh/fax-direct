type ClarityApi = {
  (command: "event", name: string): void
  (command: "set", key: string, value: string): void
}

/**
 * Records a click requesting a payment method other than Bit.
 *
 * @returns Nothing; sends a recording tag and event name, with no customer or
 * payment details. Unavailable or failing analytics never prevent the notice
 * opening.
 */
export function trackOtherPaymentMethodRequest(): void {
  if (typeof window === "undefined") return

  const clarity = (window as Window & { clarity?: ClarityApi }).clarity
  if (!clarity) return

  try {
    clarity("set", "other_payment_requested", "true")
    clarity("event", "other_payment_method_requested")
  } catch {
    // Analytics must not prevent the payment-method notice from opening.
  }
}

/**
 * Records an unsupported file selection with its filename.
 * Only metadata is sent to Clarity, never file contents. The event identifies
 * the selection attempt; the filename tag applies to the recording's session.
 *
 * @param fileName - Original filename selected by the user, without its path.
 * @returns Nothing; unavailable or failing analytics never block validation.
 */
export function trackUnsupportedDocumentSelection(
  fileName: string
): void {
  if (typeof window === "undefined") return

  const clarity = (window as Window & { clarity?: ClarityApi }).clarity
  if (!clarity) return

  try {
    clarity("set", "unsupported", fileName)
    clarity("event", "unsupported_document_selected")
  } catch {
    // Analytics must not prevent the unsupported-format message from showing.
  }
}
