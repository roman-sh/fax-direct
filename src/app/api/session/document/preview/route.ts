import { getCloudflareContext } from "@opennextjs/cloudflare"

import { createR2DocumentUrls } from "@/server/document/r2-document-urls"
import { getExistingFaxBrowserSessionId } from "@/server/session/fax-browser-session.service"
import { DOCUMENT_STATUS } from "@/shared/session/fax-session-status"

export const runtime = "nodejs"

/** Streams the session's prepared PDF from the Worker to the inline preview. */
export async function GET(): Promise<Response> {
  return openPreview("pdf")
}

/**
 * Issues a read-only preview URL for the current browser's prepared PDF.
 *
 * @returns No-store JSON containing `{ url }`, signed for one hour, or an error
 * message when the session, prepared PDF, stored object or signing config is
 * unavailable. The cookie chooses the session: the client cannot supply an
 * object key. The shared signer creates GET and PUT URLs, but only the read
 * URL is returned; no R2 credentials or write URL are exposed to the client.
 */
export async function POST(): Promise<Response> {
  return openPreview("signed-url")
}

async function openPreview(kind: "pdf" | "signed-url"): Promise<Response> {
  try {
    const sessionId = await getExistingFaxBrowserSessionId()

    if (!sessionId) {
      return errorResponse(
        "SESSION_REQUIRED",
        "לא מצאנו את פרטי השליחה. רעננו את העמוד ונסו שוב.",
        401
      )
    }

    const { env } = getCloudflareContext()
    const session = await env.FAX_SESSIONS.getByName(sessionId).getSession()
    const document = session.document

    // All non-PDF uploads become PDFs before reaching `ready`. Never expose the
    // original upload while it is still being converted or after it failed.
    if (
      document?.status !== DOCUMENT_STATUS.ready ||
      document.format !== "pdf"
    ) {
      return errorResponse(
        "DOCUMENT_NOT_READY",
        "המסמך עדיין לא מוכן לתצוגה מקדימה. נסו שוב לאחר סיום העיבוד.",
        409
      )
    }

    if (kind === "pdf") {
      const storedPdf = await env.FAX_DOCUMENTS.get(document.objectKey)
      if (!storedPdf) return documentUnavailable()

      return new Response(storedPdf.body, {
        headers: {
          "Content-Type": "application/pdf",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      })
    }

    // The native viewer uses a signed URL. Check that the temporary file still exists.
    if (!(await env.FAX_DOCUMENTS.head(document.objectKey))) return documentUnavailable()

    const { readUrl } = await createR2DocumentUrls(document.objectKey, env)

    return Response.json({ url: readUrl }, {
      headers: { "Cache-Control": "no-store" },
    })
  } catch {
    // Signed URLs grant document access. Do not log a URL, credentials or
    // provider error details that could contain either of them.
    console.error(kind === "pdf" ? "Could not stream the prepared PDF." : "Could not create a document preview URL.")
    return errorResponse(
      "PREVIEW_UNAVAILABLE",
      "לא הצלחנו לפתוח את התצוגה המקדימה. נסו שוב.",
      503
    )
  }
}

function documentUnavailable(): Response {
  return errorResponse(
    "DOCUMENT_UNAVAILABLE",
    "המסמך כבר אינו זמין לתצוגה מקדימה.",
    404
  )
}

function errorResponse(code: string, message: string, status: number): Response {
  return Response.json({ code, message }, {
    status,
    headers: { "Cache-Control": "no-store" },
  })
}
