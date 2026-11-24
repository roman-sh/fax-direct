/** Receives PayMe's asynchronous sale callbacks. */
import type { z } from "zod"

import { payMeWebhookSchema } from "@/server/payment/payme-webhook.schema"
import { signalPaymentCompleted } from "@/server/payment/payment.service"

/** Validates the callback and signals the payment Workflow on sale completion. */
export async function POST(request: Request): Promise<Response> {
  let callback: z.infer<typeof payMeWebhookSchema>

  try {
    // Convert submitted field/value pairs into a plain object for Zod to validate.
    callback = payMeWebhookSchema.parse(
      Object.fromEntries(await request.formData())
    )
  } catch (error) {
    // Reject unreadable form data or invalid notification and Workflow routing fields.
    console.error("Invalid PayMe callback:", error)
    return new Response(null, { status: 400 })
  }

  switch (callback.type) {
    case "sale-complete":
      try {
        // Deliberately trust success without signature checks or PayMe readback.
        // This accepts forged-payment risk for a known active workflow ID.
        await signalPaymentCompleted(callback.workflowId)
        return new Response(null, { status: 200 })
      } catch (error) {
        // Event delivery failed; do not acknowledge success, so PayMe can retry.
        console.error("Could not signal payment completion:", error)
        return new Response(null, { status: 503 })
      }

    default:
      // Leave checkout open and keep waiting; PayMe owns attempt recovery.
      // A failure notification does not guarantee the sale is retryable.
      console.info(
        "Ignoring unsupported PayMe notification:",
        callback.notifyType
      )
      return new Response(null, { status: 200 })
  }
}
