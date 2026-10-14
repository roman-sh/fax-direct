/**
 * Creates or restores the browser's fax-session identity.
 *
 * An authenticated, encrypted Iron Session cookie contains a human-friendly
 * Crockford Base32 code. That code is the Durable Object name, so Cloudflare
 * can route every request from this browser to the same FaxSession instance
 * without a database lookup.
 *
 * A new, expired, or tampered cookie receives a fresh code and an empty response
 * without activating a Durable Object unless ad attribution must be saved.
 * Existing cookies call getSession() to restore state. This is a POST because
 * it may set the cookie, and every response is marked no-store.
 */
import { getCloudflareContext } from "@opennextjs/cloudflare"

import { getOrCreateFaxBrowserSession } from "@/server/session/fax-browser-session.service"
import {
  EMPTY_FAX_SESSION_DATA,
  type FaxSessionData,
} from "@/shared/session/fax-session.types"

export const runtime = "nodejs"

type SessionRequestBody = {
  gclid?: string | null
}

/** Optional `{ gclid }` input is stored privately and never returned. */
export async function POST(request: Request): Promise<Response> {
  try {
    const body = await request.json<SessionRequestBody>()
    const gclid = body.gclid
    const browserSession = await getOrCreateFaxBrowserSession()

    const { env } = getCloudflareContext()
    const sessionObject = env.FAX_SESSIONS.getByName(browserSession.sessionId)

    if (gclid) {
      await sessionObject.setGclid(gclid)
    }

    if (browserSession.created) {
      return sessionResponse(EMPTY_FAX_SESSION_DATA)
    }

    const session = await sessionObject.getSession()

    return sessionResponse(session)
  } catch (error) {
    console.error("Could not initialize fax session:", error)

    return Response.json(
      {
        code: "SESSION_UNAVAILABLE",
        message: "לא הצלחנו להתחיל את השליחה. נסו שוב.",
      },
      {
        status: 503,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    )
  }
}

function sessionResponse(session: FaxSessionData): Response {
  return Response.json(session, {
    headers: {
      "Cache-Control": "no-store",
    },
  })
}
