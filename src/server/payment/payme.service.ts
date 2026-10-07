/**
 * Implements Fax Direct's PayMe boundary for creating one hosted sale.
 * Application orchestration, persistence, and browser state remain elsewhere.
 */
import {
  payMeGenerateSaleResponseSchema,
  payMeGetSalesResponseSchema,
  type PayMeError,
} from "@/server/payment/payme.schema"
import { PAYMENT_STATUS } from "@/shared/session/fax-session-status"

/** Application values required to create one PayMe sale. */
export type GeneratePayMeSaleInput = {
  /** Amount in the currency's smallest unit; for ILS, this is agorot. */
  amountMinorUnits: number
  callbackUrl: string
  /** Language code configured for the market's PayMe checkout. */
  language: string
  /** Product description shown on the PayMe-hosted checkout. */
  productName: string
  /** Where PayMe returns the customer's browser after a successful payment. */
  returnUrl: string
  transactionId: string
}

/** Provider identifiers and checkout details returned for a created sale. */
export type GeneratePayMeSaleResult = {
  /** Hosted PayMe page displayed to the customer. */
  checkoutUrl: string
  /** Currency echoed by PayMe. */
  currency: "ILS"
  /** Payment method echoed by PayMe. */
  paymentMethod: "multi"
  /** Numeric sale code assigned by PayMe. */
  payMeSaleCode: number
  /** Unique sale identifier assigned by PayMe. */
  payMeSaleId: string
  /** Sale amount echoed by PayMe, in agorot. */
  price: number
  /** Fax Direct session identifier echoed by PayMe. */
  transactionId: string
}

export type PayMeSaleState =
  | typeof PAYMENT_STATUS.paid
  | typeof PAYMENT_STATUS.failed
  | typeof PAYMENT_STATUS.pending

export type GetPayMeSaleStateResult = {
  providerStatus: string | null
  state: PayMeSaleState
}

const PAYME_SALE_STATUS = {
  authorized: "authorized",
  canceled: "canceled",
  completed: "completed",
  failed: "failed",
  initial: "initial",
  voided: "voided",
} as const

const PAID_PAYME_SALE_STATUSES = new Set<string>([
  PAYME_SALE_STATUS.authorized,
  PAYME_SALE_STATUS.completed,
])

const FAILED_PAYME_SALE_STATUSES = new Set<string>([
  PAYME_SALE_STATUS.canceled,
  PAYME_SALE_STATUS.failed,
  PAYME_SALE_STATUS.voided,
])

/**
 * Identifies errors raised by the PayMe boundary. The standard `message`
 * remains readable in logs, while native `Error.cause` preserves the validated
 * provider response for later semantic-code mapping.
 */
export class PayMeServiceError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = "PayMeServiceError"
  }
}

/** Groups the PayMe operations used by the payment flow. */
export class PayMeService {
  constructor(
    private readonly sellerId: string,
    private readonly baseUrl: string
  ) {
    if (!sellerId || !baseUrl) {
      throw new PayMeServiceError("PayMe is not configured.")
    }
  }

  /**
   * Creates a regular J4 multi-method sale and returns the hosted checkout details.
   * PayMe reports ordinary API rejections in JSON with HTTP status 200, so the
   * response body's `status_code` is authoritative rather than `response.ok`.
   */
  async generateSale({
    amountMinorUnits,
    callbackUrl,
    language,
    productName,
    returnUrl,
    transactionId,
  }: GeneratePayMeSaleInput): Promise<GeneratePayMeSaleResult> {
    const response = await fetch(`${this.baseUrl}/generate-sale`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        seller_payme_id: this.sellerId,
        sale_price: amountMinorUnits,
        currency: "ILS",
        product_name: productName,
        transaction_id: transactionId,
        sale_type: "sale",
        // PayMe presents the methods enabled for this merchant on one sale.
        sale_payment_method: "multi",
        sale_callback_url: callbackUrl,
        // Returns the customer to our own delivery status instead of leaving
        // them on PayMe's confirmation page. It is a browser redirect only:
        // callbacks and browser returns only wake reconciliation, which queries
        // PayMe before accepting the payment result.
        sale_return_url: returnUrl,
        language, // Market language used on PayMe-hosted screens.
      })
    })

    const rawBody: unknown = await response.json()
    const result = payMeGenerateSaleResponseSchema.safeParse(rawBody)

    // A body outside both documented shapes cannot safely enter our models.
    if (!result.success) {
      throw new PayMeServiceError(
        "PayMe returned an invalid generate-sale response.",
        { cause: result.error }
      )
    }

    // Validated and typed PayMe response.
    const payme = result.data

    // PayMe uses status_code 1 for a rejected request, usually over HTTP 200.
    if (payme.status_code === 1) {
      // Keep the human-readable fields in Error.message and the complete,
      // validated PayMe error object in the standard Error.cause property.
      throw new PayMeServiceError(createPayMeErrorMessage(payme), {
        cause: result.data,
      })
    }

    // PayMe pre-fills its required buyer fields from the hosted page URL.
    // These generic details keep the fax flow anonymous to the customer.
    const checkoutUrl = new URL(payme.sale_url)
    checkoutUrl.searchParams.set("first_name", "לקוח")
    checkoutUrl.searchParams.set("last_name", "מזדמן")
    checkoutUrl.searchParams.set("phone", "0500000000")
    checkoutUrl.searchParams.set("email", "guest@fax.direct")

    return {
      checkoutUrl: checkoutUrl.toString(),
      currency: payme.currency,
      paymentMethod: payme.sale_payment_method,
      payMeSaleCode: payme.payme_sale_code,
      payMeSaleId: payme.payme_sale_id,
      price: payme.price,
      transactionId: payme.transaction_id,
    }
  }

  /** Reads PayMe's authoritative state for one exact application sale. */
  async getSaleState(
    payMeSaleId: string,
    transactionId: string
  ): Promise<GetPayMeSaleStateResult> {
    const response = await fetch(`${this.baseUrl}/get-sales`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        seller_payme_id: this.sellerId,
        sale_payme_id: payMeSaleId,
        transaction_id: transactionId,
        // get-sales remains a paginated endpoint even when filtered by an
        // exact sale ID, so request only the single matching result.
        page_size: 1,
        page: 1,
      }),
    })

    const rawBody: unknown = await response.json()
    const result = payMeGetSalesResponseSchema.safeParse(rawBody)

    if (!result.success) {
      throw new PayMeServiceError(
        "PayMe returned an invalid get-sales response.",
        { cause: result.error }
      )
    }

    // PayMe uses status_code 1 for an API-level rejection, usually even when
    // the HTTP request itself succeeded with status 200.
    if (result.data.status_code === 1) {
      throw new PayMeServiceError(createPayMeErrorMessage(result.data), {
        cause: result.data,
      })
    }

    // get-sales always returns an items array, even when filtered by one exact
    // sale ID. Verify both PayMe's ID and our transaction ID instead of trusting
    // the first item in the response.
    const sale = result.data.items.find(
      (item) =>
        item.sale_payme_id === payMeSaleId &&
        item.transaction_id === transactionId
    )

    if (!sale) {
      throw new PayMeServiceError(
        "PayMe did not return the requested sale."
      )
    }

    // In Fax Direct, paid means the payment permits fax delivery. Both a
    // captured sale and an authorization satisfy that application-level gate.
    if (PAID_PAYME_SALE_STATUSES.has(sale.sale_status)) {
      return {
        providerStatus: sale.sale_status,
        state: PAYMENT_STATUS.paid,
      }
    }

    // PayMe has several terminal unsuccessful statuses; the application maps
    // all of them to one failed state while retaining the exact provider value.
    if (FAILED_PAYME_SALE_STATUSES.has(sale.sale_status)) {
      return {
        providerStatus: sale.sale_status,
        state: PAYMENT_STATUS.failed,
      }
    }

    // Initial is PayMe's known pre-payment state: the sale exists, but the
    // customer has not completed a payment attempt yet.
    if (sale.sale_status === PAYME_SALE_STATUS.initial) {
      return {
        providerStatus: sale.sale_status,
        state: PAYMENT_STATUS.pending,
      }
    }

    throw new PayMeServiceError(
      `PayMe returned an unsupported sale status: ${sale.sale_status}.`
    )
  }
}

// -----------------------------------------------------------------------------
// HELPERS
// -----------------------------------------------------------------------------

/** Builds the server-log message from the details PayMe supplied. */
function createPayMeErrorMessage(error: PayMeError): string {
  // A rejected PayMe response returns its main error description in
  // status_error_details and may provide extra context, such as the rejected
  // value, in status_additional_info.
  const message = [
    error.status_error_details,
    error.status_additional_info,
  ]
    .filter(
      (value): value is string | number =>
        typeof value === "string" || typeof value === "number"
    )
    .join(" — ")

  return message || "No error message was provided by PayMe."
}
