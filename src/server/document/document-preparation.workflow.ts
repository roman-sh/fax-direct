/**
 * Detects and prepares one uploaded document, then publishes its final state.
 *
 * The upload route has already claimed the session as `processing` and stored
 * the bytes in R2. This Workflow owns the slower preparation work so it can
 * survive the request that accepted the upload.
 */
import {
  WorkflowEntrypoint,
  type WorkflowEvent,
  type WorkflowStep,
} from "cloudflare:workers"
import {
  fileTypeFromStream,
  type FileTypeResult,
} from "file-type"

import type { MarketConfig } from "@/server/config/market-config.schema"
import { getMarketConfig } from "@/server/config/market-config.service"
import {
  createImageToPdfJob,
  createPdfConversionJob,
  type CreatePdfConversionJobInput,
} from "@/server/document/cloudconvert.service"
import {
  DOCUMENT_CONVERSION_RESULT_EVENT,
  type DocumentConversionResult,
} from "@/server/document/document-conversion.constants"
import { createR2DocumentUrls } from "@/server/document/r2-document-urls"
import { calculateFaxQuote } from "@/server/quote/quote.service"
import { ACCEPTED_DOCUMENT_FORMATS } from "@/shared/document/document-formats"
import {
  inspectPdfFile,
  PdfInspectionError,
} from "@/shared/pdf/inspect-pdf"
import { DOCUMENT_STATUS } from "@/shared/session/fax-session-status"
import type {
  FaxDocumentErrorCode,
  FaxDocumentFormat,
  FaxSessionQuote,
} from "@/shared/session/fax-session.types"

export type DocumentPreparationWorkflowParams = {
  sessionId: string
}

type DocumentPreparationResult =
  | {
      status: typeof DOCUMENT_STATUS.ready
      pageCount: number
      sizeBytes: number
      format: FaxDocumentFormat
      quote: FaxSessionQuote
    }
  | {
      status: typeof DOCUMENT_STATUS.failed
      error: FaxDocumentErrorCode
    }

type StoredDocument = {
  bytes: ArrayBuffer
  originalName: string
  sizeBytes: number
}

type DocumentValidationResult =
  | {
      isValid: true
      pageCount: number
    }
  | {
      isValid: false
      error: FaxDocumentErrorCode
    }

type DetectedDocument = {
  objectKey: string
  originalName: string
  format: FileTypeResult | null
}

/** Prepares the document currently claimed by one browser session. */
export class DocumentPreparationWorkflow extends WorkflowEntrypoint<
  CloudflareEnv,
  DocumentPreparationWorkflowParams
> {
  async run(
    event: Readonly<WorkflowEvent<DocumentPreparationWorkflowParams>>,
    step: WorkflowStep
  ): Promise<void> {
    // The upload route starts one Workflow with the browser session ID. The
    // session contains the R2 object key and the document processing state.
    const { sessionId } = event.payload
    const sessionObject = this.env.FAX_SESSIONS.getByName(sessionId)

    let result: DocumentPreparationResult

    try {
      // Identify the stored file before deciding which preparation path owns
      // it. Only small metadata crosses the Workflow step boundary; the file
      // itself remains in R2.
      const detectedDocument = await step.do(
        "detect-document-type",
        async () => {
          const session = await sessionObject.getSession()
          const document = session.document

          // Only a document accepted by the upload route may be prepared.
          if (document?.status !== DOCUMENT_STATUS.processing) {
            throw new Error(
              `Fax session ${sessionId} has no processing document.`
            )
          }

          // The document metadata points to the original file stored in R2.
          const storedFile = await this.env.FAX_DOCUMENTS.get(
            document.objectKey
          )

          if (!storedFile) {
            throw new Error(
              `Fax session ${sessionId} has no document in R2.`
            )
          }

          return {
            objectKey: document.objectKey,
            originalName: document.originalName,
            format: (await fileTypeFromStream(storedFile.body)) ?? null,
          } satisfies DetectedDocument
        }
      )

      const format = detectedDocument.format

      // Establish that detection succeeded before reading the format's fields.
      if (!format) {
        await step.do("publish-document-failure", async () => {
          await sessionObject.failDocument("INVALID_FILE_TYPE")
        })
        return
      }

      // A PDF is already in the delivery format. Every other accepted format
      // must finish conversion before entering the PDF validation step below.
      if (format.ext !== "pdf") {
        // Check support separately from detection. An image MIME type alone
        // would also admit excluded formats such as TIFF.
        if (
          !ACCEPTED_DOCUMENT_FORMATS.some(
            (extension) => extension === format.ext
          )
        ) {
          await step.do("publish-document-failure", async () => {
            await sessionObject.failDocument("INVALID_FILE_TYPE")
          })
          return
        }

        const conversionKind = format.mime.startsWith("image/")
          ? "image"
          : "document"

        // Both converters read the original from R2 and export a PDF to the
        // same object key. Only the provider's conversion task differs.
        switch (conversionKind) {
          case "image":
            await step.do(
              "start-image-to-pdf-conversion",
              {
                retries: { limit: 0, delay: 0 },
              },
              async () => {
                const input = await createDocumentConversionInput(
                  detectedDocument,
                  event.instanceId,
                  this.env
                )

                await createImageToPdfJob({
                  ...input,
                  inputFormat: format.ext,
                })
              }
            )
            break

          case "document":
            // DOCX is currently the only accepted non-image conversion format.
            await step.do(
              "start-docx-to-pdf-conversion",
              {
                retries: { limit: 0, delay: 0 },
              },
              async () => {
                const input = await createDocumentConversionInput(
                  detectedDocument,
                  event.instanceId,
                  this.env
                )

                await createPdfConversionJob({
                  ...input,
                  inputFormat: format.ext,
                })
              }
            )
            break
        }

        // Job creation only starts conversion. Each job carries event.instanceId
        // (this preparation run's ID) as its tag. CloudConvert includes that tag
        // in the webhook callback; our handler uses it to find this Workflow run
        // and sends { event: "job.finished" } or { event: "job.failed" }.
        // `conversion.payload` is that message, not the converted file or the
        // raw provider response. job.finished includes the PDF export to R2.
        // A timeout fails preparation but does not cancel the provider job.
        const conversion = await step.waitForEvent<DocumentConversionResult>(
          "wait-for-document-conversion",
          {
            type: DOCUMENT_CONVERSION_RESULT_EVENT,
            timeout: "1 minute",
          }
        )

        if (conversion.payload.event !== "job.finished") {
          throw new Error("Document conversion did not finish.")
        }
      }

      // Both paths now point to PDF bytes in R2. Keep the original upload name
      // for the session, but validate and record the current PDF's size/pages.
      result = await step.do("prepare-document-for-fax", async () => {
        const storedDocument = await loadStoredDocument(
          detectedDocument,
          this.env.FAX_DOCUMENTS
        )
        const config = await getMarketConfig(
          "IL",
          this.env.MARKET_CONFIG
        )
        const validation = await validatePdfAndCountPages(
          storedDocument,
          config
        )

        if (!validation.isValid) {
          return failedDocument(validation.error)
        }

        return {
          status: DOCUMENT_STATUS.ready,
          pageCount: validation.pageCount,
          sizeBytes: storedDocument.sizeBytes,
          format: "pdf",
          quote: calculateFaxQuote(config),
        } satisfies DocumentPreparationResult
      })
    } catch (error) {
      // Infrastructure and unexpected preparation failures cannot produce a
      // usable document, so publish a retryable processing failure.
      console.error("document_preparation_failed", {
        sessionId,
        error: error instanceof Error ? error.message : String(error),
      })

      await step.do("mark-processing-failed", async () => {
        await sessionObject.failDocument("PROCESSING_FAILED")
        return null
      })

      return
    }

    // Publish the preparation result through the session Durable Object. Its
    // WebSocket broadcast updates every browser viewing this fax session.
    switch (result.status) {
      case DOCUMENT_STATUS.ready:
        await step.do("finalize-document", async () => {
          await sessionObject.finalizeDocument(
            {
              pageCount: result.pageCount,
              sizeBytes: result.sizeBytes,
              format: result.format,
            },
            result.quote
          )
          return null
        })
        break

      case DOCUMENT_STATUS.failed:
        await step.do("publish-document-failure", async () => {
          await sessionObject.failDocument(result.error)
          return null
        })
        break
    }
  }
}

/**
 * Builds the input needed to start a CloudConvert conversion job.
 * Signs temporary GET and PUT URLs for the document's existing R2 object.
 *
 * @param document - Uploaded document metadata: its R2 key and original filename.
 * @param workflowInstanceId - Preparation run ID placed in the CloudConvert
 * job tag so the webhook can signal the correct workflow run.
 * @param env - R2 account, bucket and credentials used to sign the URLs.
 * @returns The original filename, workflow run ID, a read URL for the
 * uploaded file and a write URL for the converted PDF.
 * @throws If R2 signing credentials are missing or URL signing fails.
 */
async function createDocumentConversionInput(
  document: DetectedDocument,
  workflowInstanceId: string,
  env: CloudflareEnv
): Promise<Omit<CreatePdfConversionJobInput, "inputFormat">> {
  const accessKeyId = env.R2_ACCESS_KEY_ID
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY

  if (!accessKeyId || !secretAccessKey) {
    throw new Error("R2 URL signing is not configured.")
  }

  const { readUrl, writeUrl } = await createR2DocumentUrls(
    document.objectKey,
    {
      accountId: env.R2_ACCOUNT_ID,
      bucketName: env.R2_BUCKET_NAME,
      accessKeyId,
      secretAccessKey,
    }
  )

  return {
    originalName: document.originalName,
    readUrl,
    workflowInstanceId,
    writeUrl,
  }
}

/** Loads the current PDF bytes from R2, including any conversion output. */
async function loadStoredDocument(
  document: DetectedDocument,
  bucket: R2Bucket
): Promise<StoredDocument> {
  const storedFile = await bucket.get(document.objectKey)

  if (!storedFile) {
    throw new Error(
      `Document '${document.objectKey}' disappeared from R2 during preparation.`
    )
  }

  const bytes = await storedFile.arrayBuffer()

  return {
    bytes,
    originalName: document.originalName,
    sizeBytes: bytes.byteLength,
  }
}

/** Validates a PDF and returns the page count needed for fax delivery. */
async function validatePdfAndCountPages(
  document: StoredDocument,
  config: MarketConfig
): Promise<DocumentValidationResult> {
  const file = new File([document.bytes], document.originalName, {
    type: "application/pdf",
  })

  try {
    const { pageCount } = await inspectPdfFile(file, config.fax)

    return {
      isValid: true,
      pageCount,
    }
  } catch (error) {
    if (error instanceof PdfInspectionError) {
      return {
        isValid: false,
        error: error.code,
      }
    }

    throw error
  }
}

/** Creates the final session result for a document rejected during preparation. */
function failedDocument(
  error: FaxDocumentErrorCode
): DocumentPreparationResult {
  return {
    status: DOCUMENT_STATUS.failed,
    error,
  }
}
