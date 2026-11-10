import { z } from "zod"

export const PAYMENT_METHOD_VALUES = [
  "bit",
  "multi",
  "google-pay",
  "apple-pay",
] as const

export const paymentMethodSchema = z.enum(PAYMENT_METHOD_VALUES)
export type PaymentMethod = z.infer<typeof paymentMethodSchema>
