/**
 * Starts the first fax delivery for the signed browser session; no request body
 * is needed. This route creates the fax-delivery Workflow and never restarts
 * one. Manual resending uses POST /api/session/fax/retry instead.
 *
 * The empty response acknowledges scheduling, not a delivery confirmation;
 * later session updates carry the actual fax progress.
 */
import {
  FaxPaymentRequiredError,
  scheduleFaxDelivery,
} from "@/server/fax/fax-delivery.service"
import { getOrCreateFaxBrowserSession } from "@/server/session/fax-browser-session.service"

export async function POST(): Promise<Response> {
  try {
    const { sessionId } = await getOrCreateFaxBrowserSession()
    await scheduleFaxDelivery(sessionId)

    return new Response(null, { status: 204 })
  } catch (error) {
    if (error instanceof FaxPaymentRequiredError) {
      return new Response(null, { status: 403 })
    }

    // Keep the original details in server logs. Let a generic error propagate
    // to Next.js; the frontend handles the failed response without classifying it.
    console.error("Could not start fax delivery:", error)
    throw new Error("Could not start fax delivery.")
  }
}
