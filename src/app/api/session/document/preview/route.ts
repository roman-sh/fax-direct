import { getCloudflareContext } from "@opennextjs/cloudflare"

import { createR2DocumentUrls } from "@/server/document/r2-document-urls"
import { getExistingFaxBrowserSessionId } from "@/server/session/fax-browser-session.service"
import { DOCUMENT_STATUS } from "@/shared/session/fax-session-status"

export const runtime = "nodejs"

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

    // Images and DOCX become PDFs before reaching `ready`. Never expose the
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

    // Session metadata can outlive the temporary R2 object. Report its removal
    // before handing the viewer a link that cannot load a document.
    if (!(await env.FAX_DOCUMENTS.head(document.objectKey))) {
      return errorResponse(
        "DOCUMENT_UNAVAILABLE",
        "המסמך כבר אינו זמין לתצוגה מקדימה.",
        404
      )
    }

    if (
      !env.R2_ACCESS_KEY_ID ||
      !env.R2_SECRET_ACCESS_KEY ||
      !env.R2_ACCOUNT_ID ||
      !env.R2_BUCKET_NAME
    ) {
      return errorResponse(
        "PREVIEW_UNAVAILABLE",
        "התצוגה המקדימה אינה זמינה כרגע. נסו שוב מאוחר יותר.",
        503
      )
    }

    const { readUrl } = await createR2DocumentUrls(
      document.objectKey,
      {
        accountId: env.R2_ACCOUNT_ID,
        bucketName: env.R2_BUCKET_NAME,
        accessKeyId: env.R2_ACCESS_KEY_ID,
        secretAccessKey: env.R2_SECRET_ACCESS_KEY,
      }
    )

    return Response.json({ url: readUrl }, {
      headers: { "Cache-Control": "no-store" },
    })
  } catch {
    // Signed URLs grant document access. Do not log a URL, credentials or
    // provider error details that could contain either of them.
    console.error("Could not create a document preview URL.")
    return errorResponse(
      "PREVIEW_UNAVAILABLE",
      "לא הצלחנו לפתוח את התצוגה המקדימה. נסו שוב.",
      503
    )
  }
}

function errorResponse(code: string, message: string, status: number): Response {
  return Response.json({ code, message }, {
    status,
    headers: { "Cache-Control": "no-store" },
  })
}
