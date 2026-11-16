/**
 * Manually resends a fax for the signed browser session; no request body needed.
 * The retry helper checks that the existing fax-delivery Workflow has failed or
 * been terminated, then restarts that Workflow without changing the session DO.
 * This route never creates a missing Workflow; initial sending uses
 * POST /api/session/fax. Progress still arrives through session WebSocket updates.
 */
import {
  FaxPaymentRequiredError,
  retryFaxDelivery,
} from "@/server/fax/fax-delivery.service"
import { getOrCreateFaxBrowserSession } from "@/server/session/fax-browser-session.service"

export async function POST(): Promise<Response> {
  try {
    const { sessionId } = await getOrCreateFaxBrowserSession()
    await retryFaxDelivery(sessionId)

    // Acknowledge only. Returning the old failed session could overwrite a newer
    // WebSocket update; the browser waits for delivery progress instead.
    return new Response(null, { status: 204 })
  } catch (error) {
    if (error instanceof FaxPaymentRequiredError) {
      return new Response(null, { status: 403 })
    }

    // Log the actual cause here, but propagate only a generic error. The browser
    // shows its own friendly message rather than depending on an error JSON body.
    console.error("Could not retry fax delivery:", error)
    throw new Error("Could not retry fax delivery.")
  }
}
