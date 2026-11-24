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

/**
 * Reads the fax session already carried by this browser without creating one.
 * PayMe's return request uses this to identify which sale should be checked.
 */
export async function getExistingFaxBrowserSessionId(): Promise<string | null> {
  const session = await openFaxBrowserSession()

  return session.sessionId ?? null
}

/**
 * Opens the authenticated, encrypted browser cookie that identifies one fax
 * session. Iron Session returns an empty object for missing, expired, or
 * tampered seals, allowing the caller to initialize a new session safely.
 */
export async function getOrCreateFaxBrowserSession(): Promise<{
  created: boolean
  sessionId: string
}> {
  const session = await openFaxBrowserSession()

  if (session.sessionId) {
    return {
      created: false,
      sessionId: session.sessionId,
    }
  }

  session.sessionId = createFaxSessionId()
  await session.save()

  return {
    created: true,
    sessionId: session.sessionId,
  }
}

/**
 * Sets the encrypted browser cookie to the supplied session ID.
 * Omit the ID to generate a new one. The handoff supplies the ID under which
 * it has already saved the file and recipient.
 *
 * Replacing this cookie switches which session the browser restores. The
 * previous session's records, payments, and running Workflows remain unchanged.
 */
export async function mintFaxBrowserSession(
  sessionId = createFaxSessionId()
): Promise<string> {
  // This iron-session object holds the browser cookie's payload: { sessionId }.
  const session = await openFaxBrowserSession()

  // Set the new session ID in the cookie payload.
  session.sessionId = sessionId
  // Encrypt the updated payload and add Set-Cookie to the HTTP response.
  await session.save()

  return session.sessionId
}

/** Reads the browser cookie and returns its payload as an iron-session object. */
async function openFaxBrowserSession() {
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
