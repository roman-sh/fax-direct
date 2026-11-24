import "server-only"

import { getCloudflareContext } from "@opennextjs/cloudflare"

import type { DocumentPreparationWorkflowParams } from "@/server/document/document-preparation.workflow"
import type {
  FaxSessionData,
  FaxSessionDocumentFile,
} from "@/shared/session/fax-session.types"

export type DocumentUploadServiceErrorCode =
  | "DOCUMENT_PROCESSING"
  | "DOCUMENT_UPLOAD_FAILED"

export class DocumentUploadServiceError extends Error {
  constructor(readonly code: DocumentUploadServiceErrorCode) {
    super(code)
    this.name = "DocumentUploadServiceError"
  }
}

/**
 * Stores the uploaded file for the given session and starts document preparation.
 * The preparation Workflow validates the file type, size, and page count.
 */
export async function uploadFaxDocument({
  file,
  sessionId,
}: {
  file: File
  sessionId: string
}): Promise<FaxSessionData> {
  const document: FaxSessionDocumentFile = {
    objectKey: sessionId,
    originalName: file.name,
    sizeBytes: file.size,
  }
  const { env } = getCloudflareContext()
  const sessionObject = env.FAX_SESSIONS.getByName(sessionId)

  let session: FaxSessionData

  // Mark the document as processing before storing the file.
  // Reject this upload if another document is still being prepared.
  try {
    session = await sessionObject.processDocumentUpload(document)
  } catch (error) {
    // RPC preserves the error message, but not a custom error's class identity.
    if (error instanceof Error && error.message === "DOCUMENT_PROCESSING") {
      throw new DocumentUploadServiceError("DOCUMENT_PROCESSING")
    }

    console.error("Could not process document upload:", error)
    throw new DocumentUploadServiceError("DOCUMENT_UPLOAD_FAILED")
  }

  try {
    // Store the original file under the session ID in R2.
    await env.FAX_DOCUMENTS.put(sessionId, file)

    // Start preparation only after the original file has been stored.
    await env.DOCUMENT_PREPARATION_WORKFLOW.create({
      params: {
        sessionId,
      } satisfies DocumentPreparationWorkflowParams,
    })
  } catch (error) {
    console.error("Could not start document preparation:", error)

    // If storage or preparation startup fails, mark the document as failed
    // so the user can retry. Still report the upload failure if this update fails.
    try {
      await sessionObject.failDocument("PROCESSING_FAILED")
    } catch (failureError) {
      console.error("Could not publish document preparation failure:", {
        sessionId,
        error:
          failureError instanceof Error
            ? failureError.message
            : String(failureError),
      })
    }

    throw new DocumentUploadServiceError("DOCUMENT_UPLOAD_FAILED")
  }

  return session
}
