/** Parses webhook routing fields; does not authenticate or verify the payment. */
import { z } from "zod"

export const payMeWebhookSchema = z
  .object({
    notify_type: z.string(),
    payme_status: z.string().optional(),
    transaction_id: z.string().optional(),
  })
  .transform((webhook, context) => {
    switch (webhook.notify_type) {
      case "sale-complete":
        if (webhook.payme_status !== "success") {
          return {
            type: "other" as const,
            notifyType: webhook.notify_type,
          }
        }

        if (!webhook.transaction_id) {
          context.addIssue({
            code: "custom",
            path: ["transaction_id"],
            message: "Expected a workflow ID.",
          })
          return z.NEVER
        }

        return {
          type: "sale-complete" as const,
          workflowId: webhook.transaction_id,
        }

      default:
        return {
          type: "other" as const,
          notifyType: webhook.notify_type,
        }
    }
  })
