/**
 * Defines the PayMe responses accepted at the provider boundary. Runtime
 * validation keeps malformed sale and error payloads out of application state.
 */
import { z } from "zod"

/*
 * Historical Bit generate-sale response captured on 2026-09-29 (HTTP 200).
 * Fields marked with "<-- validated" are checked by the schema below; the
 * application now requires "multi" instead of this sample's "bit" method.
 * {
 *   "status_code": 0, <-- validated
 *   "sale_url": "https://sandbox.payme.io/sale/generate/SALE1790-713021LJ-ZOOBFVUO-WPJKJHDD", <-- validated
 *   "payme_sale_id": "SALE1790-713021LJ-ZOOBFVUO-WPJKJHDD", <-- validated
 *   "payme_sale_code": 18090968, <-- validated
 *   "price": 2500, <-- validated
 *   "transaction_id": "REF0-0000-0001", <-- validated
 *   "currency": "ILS", <-- validated
 *   "sale_payment_method": "bit", <-- historical; now requires "multi"
 *   "session": "6dZr1aN4"
 * }
 */

/** A successful hosted-sale response returned by PayMe. */
export const payMeGenerateSaleSuccessSchema = z.object({
  status_code: z.literal(0),
  sale_url: z.string().url(),
  payme_sale_id: z.string().min(1),
  payme_sale_code: z.number().int().nonnegative(),
  price: z.number().int().positive(),
  transaction_id: z.string().min(1),
  currency: z.literal("ILS"),
  sale_payment_method: z.literal("multi"),
})

/** A rejected PayMe request still normally arrives with HTTP status 200. */
export const payMeErrorSchema = z.object({
  /** Provider-level failure marker, independent of the HTTP status. */
  status_code: z.literal(1),
  /** Stable PayMe code used for programmatic error classification. */
  status_error_code: z.union([z.number(), z.string()]),
  /** Main human-readable provider diagnostic, when supplied. */
  status_error_details: z.string().optional(),
  /** Extra context such as the offending value or current sale status. */
  status_additional_info: z.union([z.string(), z.number()]).optional(),
})

export const payMeGenerateSaleResponseSchema = z.discriminatedUnion(
  "status_code",
  [payMeGenerateSaleSuccessSchema, payMeErrorSchema]
)

/** Provider diagnostics returned when PayMe rejects a request. */
export type PayMeError = z.infer<typeof payMeErrorSchema>
