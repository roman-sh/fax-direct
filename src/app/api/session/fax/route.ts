/**
 * Starts an initial fax delivery or a manual retry for the signed browser
 * session; no request body is needed. Both use the existing delivery helper,
 * which checks the session and schedules the fax-delivery Workflow.
 *
 * The response returns the preparing session, not a delivery confirmation;
 * later session updates carry the actual fax progress.
 */
import { scheduleFaxDelivery } from "@/server/fax/fax-delivery.service"
import { getOrCreateFaxBrowserSession } from "@/server/session/fax-browser-session.service"

export const runtime = "nodejs"

export async function POST(): Promise<Response> {
  try {
    const { sessionId } = await getOrCreateFaxBrowserSession()
    const session = await scheduleFaxDelivery(sessionId)

    if (!session) {
      return errorResponse(
        "FAX_NOT_AVAILABLE",
        "לא ניתן להתחיל את השליחה במצב הנוכחי.",
        409
      )
    }

    return Response.json(session, {
      headers: {
        "Cache-Control": "no-store",
      },
    })
  } catch (error) {
    console.error("Could not start fax delivery:", error)
    return errorResponse(
      "FAX_SEND_FAILED",
      "לא הצלחנו להתחיל את השליחה. נסו שוב.",
      503
    )
  }
}

function errorResponse(
  code: string,
  message: string,
  status: number
): Response {
  return Response.json(
    { code, message },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  )
}
