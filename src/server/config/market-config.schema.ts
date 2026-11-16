import { z } from "zod"

import { paymentMethodSchema } from "@/shared/payment/payment-method"

export const marketConfigSchema = z
  .object({
    fax: z
      .object({
        maxPages: z.number().int().positive(),
        maxFileBytes: z.number().int().positive(),
      })
      .strict(),
    payment: z
      .object({
        productName: z.string().min(1),
        language: z.string().min(1),
        methods: z.array(paymentMethodSchema).min(1),
        allowPayAfterDelivery: z.boolean().default(true),
      })
      .strict(),
    price: z
      .object({
        amount: z
          .string()
          .regex(/^(0|[1-9]\d*)\.\d{2}$/)
          .refine((value) => Number(value) > 0, {
            message: "Price must be greater than zero.",
          }),
        currency: z.literal("ILS"),
      })
      .strict(),
  })
  .strict()

export type MarketConfig = z.infer<typeof marketConfigSchema>
