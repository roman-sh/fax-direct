import "server-only"

import { getCloudflareContext } from "@opennextjs/cloudflare"
import { getIronSession, type SessionOptions } from "iron-session"
import { cookies } from "next/headers"

import {
  FAX_SESSION_COOKIE_NAME,
  FAX_SESSION_TTL_SECONDS,
  type FaxBrowserSession,
} from "@/shared/session/fax-browser-session"
import { createFaxSessionId } from "@/shared/session/fax-session-id"

/** Reads the session ID from the encrypted browser cookie, or returns null if absent. */
export async function getSessionId(): Promise<string | null> {
  const cookie = await openSessionCookie()

  return cookie.sessionId ?? null
}

/** Returns the browser's session ID, generating and saving one when missing. */
export async function getOrCreateSessionId(): Promise<string> {
  let sessionId = await getSessionId()

  if (sessionId) {
    return sessionId
  }

  sessionId = createFaxSessionId()
  await setSessionId(sessionId)

  return sessionId
}

/**
 * Saves the supplied session ID in the encrypted browser cookie.
 * Replacing this cookie switches which session the browser restores. The
 * previous session's records, payments, and running Workflows remain unchanged.
 */
export async function setSessionId(sessionId: string): Promise<void> {
  // This iron-session object holds the browser cookie's payload: { sessionId }.
  const cookie = await openSessionCookie()

  // Set the new session ID in the cookie payload.
  cookie.sessionId = sessionId
  // Encrypt the updated payload and add Set-Cookie to the HTTP response.
  await cookie.save()
}

/** Reads the browser cookie and returns its payload as an iron-session object. */
async function openSessionCookie() {
  const password = getCloudflareContext().env.SESSION_COOKIE_PASSWORD

  if (!password) {
    throw new Error("SESSION_COOKIE_PASSWORD is not configured.")
  }

  const options = {
    cookieName: FAX_SESSION_COOKIE_NAME,
    cookieOptions: {
      httpOnly: true,
      path: "/",
      sameSite: "lax",
      secure: true,
    },
    password,
    ttl: FAX_SESSION_TTL_SECONDS,
  } satisfies SessionOptions

  return getIronSession<FaxBrowserSession>(await cookies(), options)
}
