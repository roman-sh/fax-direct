/**
 * Creates or restores the browser's fax-session identity.
 *
 * An authenticated, encrypted Iron Session cookie contains a human-friendly
 * Crockford Base32 code. That code is the Durable Object name, so Cloudflare
 * can route every request from this browser to the same FaxSession instance
 * without a database lookup.
 *
 * Every request reads the session's Durable Object. A new object returns empty
 * session data; an existing object returns its saved data. This is a POST
 * because it may set the cookie, and every response is marked no-store.
 */
import { getCloudflareContext } from "@opennextjs/cloudflare"

import { getOrCreateSessionId } from "@/server/session/fax-browser-session.service"
import type { FaxSessionData } from "@/shared/session/fax-session.types"

export const runtime = "nodejs"

type SessionRequestBody = {
  gclid?: string | null
}

/** Optional `{ gclid }` input is stored privately and never returned. */
export async function POST(request: Request): Promise<Response> {
  try {
    const body = await request.json<SessionRequestBody>()
    const gclid = body.gclid
    const sessionId = await getOrCreateSessionId()

    const { env } = getCloudflareContext()
    const sessionObject = env.FAX_SESSIONS.getByName(sessionId)

    if (gclid) {
      await sessionObject.setGclid(gclid)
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
