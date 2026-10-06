/** Creates asynchronous PDF conversion jobs; completion is handled elsewhere. */
import { env } from "cloudflare:workers"
import { z } from "zod"

const createdJobSchema = z.object({
  data: z.object({ id: z.string().min(1) }),
})

export type CreatePdfConversionJobInput = {
  /** Format detected from the original bytes, such as docx, xlsx, or pptx. */
  inputFormat: string
  /** Original upload name shown in CloudConvert's job details. */
  originalName: string
  /** Temporary GET URL for the original file in R2. */
  readUrl: string
  /** Workflow instance ID, echoed in the job tag for webhook routing. */
  workflowInstanceId: string
  /** Temporary PUT URL for the converted PDF at the same R2 key. */
  writeUrl: string
}

/** Starts import → conversion → export and returns CloudConvert's job ID. */
export async function createPdfConversionJob({
  inputFormat,
  originalName,
  readUrl,
  workflowInstanceId,
  writeUrl,
}: CreatePdfConversionJobInput): Promise<string> {
  const response = await fetch(`${env.CLOUDCONVERT_BASE_URL}/jobs`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.CLOUDCONVERT_API_KEY}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      tag: workflowInstanceId,
      webhook_url: env.CLOUDCONVERT_WEBHOOK_URL,
      tasks: {
        import: {
          operation: "import/url",
          url: readUrl,
          filename: originalName,
        },
        convert: {
          operation: "convert",
          input: "import",
          input_format: inputFormat,
          output_format: "pdf",
        },
        export: {
          operation: "export/upload",
          input: "convert",
          url: writeUrl,
        },
      },
    }),
  })

  // Never include the provider body in errors: it may echo signed R2 URLs.
  if (!response.ok) {
    throw new Error(
      `CloudConvert rejected PDF conversion job creation (HTTP ${response.status}).`
    )
  }

  const body: unknown = await response.json()
  const result = createdJobSchema.safeParse(body)

  if (!result.success) {
    throw new Error("CloudConvert returned an invalid job creation response.")
  }

  return result.data.data.id
}
