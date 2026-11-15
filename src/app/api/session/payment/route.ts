/**
 * Starts payment for the signed browser session.
 *
 * The endpoint only starts the durable payment Workflow. Provider work
 * continues asynchronously after this request is accepted.
 */
import { getCloudflareContext } from "@opennextjs/cloudflare"
import { z } from "zod"

import { getMarketConfig } from "@/server/config/market-config.service"
import { getOrCreateFaxBrowserSession } from "@/server/session/fax-browser-session.service"
import { paymentMethodSchema } from "@/shared/payment/payment-method"

export const runtime = "nodejs"

const paymentRequestSchema = z.object({ method: paymentMethodSchema })

export async function POST(request: Request): Promise<Response> {
  let body: z.infer<typeof paymentRequestSchema>
  try {
    body = paymentRequestSchema.parse(await request.json())
  } catch (error) {
    console.error("Invalid fax payment request:", error)
    return errorResponse("INVALID_REQUEST", 400)
  }

  try {
    const { method } = body
    const config = await getMarketConfig()
    if (!config.payment.methods.includes(method)) {
      console.error("Fax payment method is disabled:", method)
      return errorResponse("PAYMENT_METHOD_UNAVAILABLE", 400)
    }

    const { sessionId } = await getOrCreateFaxBrowserSession()
    const { env } = getCloudflareContext()
    const { payment } = await env.FAX_SESSIONS.getByName(sessionId).getSession()

    // Skip checkout creation if the fax has already been paid for.
    if (payment.isPaid) return acceptedResponse()

    // createBatch skips an existing ID, so repeat requests share one checkout.
    await env.PAYMENT_WORKFLOW.createBatch([
      {
        id: `${method}-${sessionId}`,
        params: { sessionId, method },
      },
    ])

    return acceptedResponse()
  } catch (error) {
    console.error("Could not start fax payment:", error)
    return errorResponse("PAYMENT_UNAVAILABLE", 503)
  }
}

const responseHeaders = { "Cache-Control": "no-store" }

function acceptedResponse(): Response {
  return new Response(null, { status: 202, headers: responseHeaders })
}

function errorResponse(code: string, status: number): Response {
  return Response.json(
    { code, message: "לא הצלחנו לפתוח את התשלום. נסו שוב." },
    { status, headers: responseHeaders }
  )
}
