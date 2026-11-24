/**
 * Accepts one document for the current fax session.
 *
 * The route claims the session before touching its shared R2 object, stores the
 * original bytes, starts durable preparation, and returns the authoritative
 * `processing` session without waiting for document validation.
 */
import { z } from "zod"

import {
  DocumentUploadServiceError,
  uploadFaxDocument,
} from "@/server/document/document-upload.service"
import { getOrCreateFaxBrowserSession } from "@/server/session/fax-browser-session.service"

const uploadRequestSchema = z.object({ file: z.file() })

type ErrorCode =
  | "DOCUMENT_PROCESSING"
  | "DOCUMENT_UPLOAD_FAILED"
  | "INVALID_REQUEST"

export async function POST(request: Request): Promise<Response> {
  let body: z.infer<typeof uploadRequestSchema>

  // Validate the request shape here; preparation validates the file contents.
  try {
    const formData = await request.formData()
    body = uploadRequestSchema.parse({ file: formData.get("file") })
  } catch {
    return errorResponse(
      "INVALID_REQUEST",
      "לא הצלחנו לקרוא את הקובץ שנשלח.",
      400
    )
  }

  try {
    const { sessionId } = await getOrCreateFaxBrowserSession()
    const session = await uploadFaxDocument({ file: body.file, sessionId })

    // Preparation publishes the final ready or failed state asynchronously.
    return Response.json(session, { status: 202 })
  } catch (error) {
    if (
      error instanceof DocumentUploadServiceError &&
      error.code === "DOCUMENT_PROCESSING"
    ) {
      return errorResponse(
        "DOCUMENT_PROCESSING",
        "מסמך אחר כבר נמצא בעיבוד. המתינו לסיום העיבוד.",
        409
      )
    }

    if (!(error instanceof DocumentUploadServiceError)) {
      console.error("Could not upload fax document:", error)
    }

    return errorResponse(
      "DOCUMENT_UPLOAD_FAILED",
      "לא הצלחנו לשמור את המסמך. נסו שוב.",
      503
    )
  }
}

function errorResponse(
  code: ErrorCode,
  message: string,
  status: number
): Response {
  return Response.json({ code, message }, { status })
}
