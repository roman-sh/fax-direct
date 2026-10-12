/**
 * Creates or restores the browser's fax-session identity.
 *
 * An authenticated, encrypted Iron Session cookie contains a human-friendly
 * Crockford Base32 code. That code is the Durable Object name, so Cloudflare
 * can route every request from this browser to the same FaxSession instance
 * without a database lookup.
 *
 * A new, expired, or tampered cookie receives a fresh code and an empty response
 * without activating a Durable Object. Existing cookies call getSession() to
 * restore state. This is a POST because it may set the cookie, and every
 * response is marked no-store to prevent session caching.
 */
import { getCloudflareContext } from "@opennextjs/cloudflare"

import { getOrCreateFaxBrowserSession } from "@/server/session/fax-browser-session.service"
import {
  EMPTY_FAX_SESSION_DATA,
  type FaxSessionData,
} from "@/shared/session/fax-session.types"

export const runtime = "nodejs"

export async function POST(): Promise<Response> {
  try {
    const browserSession = await getOrCreateFaxBrowserSession()

    if (browserSession.created) {
      return sessionResponse(EMPTY_FAX_SESSION_DATA)
    }

    const { env } = getCloudflareContext()
    const namespace = env.FAX_SESSIONS
    const session = await namespace
      .getByName(browserSession.sessionId)
      .getSession()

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
