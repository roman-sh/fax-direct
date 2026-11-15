/** Receives PayMe's asynchronous sale callbacks. */
import { payMeWebhookSchema } from "@/server/payment/payme-webhook.schema"
import { signalPaymentCompleted } from "@/server/payment/payment.service"

export const runtime = "nodejs"

export async function POST(request: Request): Promise<Response> {
  let formData: FormData

  try {
    formData = await request.formData()
  } catch {
    // Reject requests whose body cannot be parsed as form data.
    return new Response(null, { status: 400 })
  }

  const callback = payMeWebhookSchema.safeParse(Object.fromEntries(formData))

  if (!callback.success) {
    // Required notification or workflow routing fields are invalid.
    return new Response(null, { status: 400 })
  }

  switch (callback.data.type) {
    case "sale-complete":
      try {
        // Deliberately trust success without signature checks or PayMe readback.
        // This accepts forged-payment risk for a known active workflow ID.
        await signalPaymentCompleted(callback.data.workflowId)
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
        callback.data.notifyType
      )
      return new Response(null, { status: 200 })
  }
}
