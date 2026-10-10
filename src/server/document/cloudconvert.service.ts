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

/** Starts an ordinary document-to-PDF job, such as DOCX conversion. */
export async function createPdfConversionJob(
  input: CreatePdfConversionJobInput
): Promise<string> {
  return createConversionJob(input, {
    operation: "convert",
    input: "import",
    input_format: input.inputFormat,
    output_format: "pdf",
  })
}

/**
 * Fits one image onto a portrait A4 PDF, preserving its displayed orientation
 * and aspect ratio. The canvas is A4 at 200 DPI; its 40-pixel inset leaves
 * roughly 5 mm margins. Resize may enlarge or shrink the image, while white
 * padding fills the remaining space. JPEG quality 85 limits the PDF's size.
 *
 * @param input - Signed R2 URLs, the original name, an accepted image format
 * detected from the bytes, and the workflow run ID for webhook routing.
 * @returns CloudConvert's job ID; completion arrives through the webhook.
 * @throws If job creation fails or the provider response is invalid.
 */
export async function createImageToPdfJob(
  input: CreatePdfConversionJobInput
): Promise<string> {
  return createConversionJob(input, {
    operation: "command",
    input: "import",
    engine: "imagemagick",
    command: "convert",
    arguments: [
      // Import keeps the original filename for provider-side observability.
      // Quote the path so spaces, Hebrew and shell characters remain literal.
      // [0] selects one image rather than producing pages for extra frames.
      // The detected format selects the decoder even if the name is misleading.
      quoteCommandArgument(
        `${input.inputFormat}:/input/import/${input.originalName}[0]`
      ),
      "-auto-orient", // Honor stored orientation; do not rotate to fill A4.
      "-strip", // Remove metadata after applying the stored orientation.
      "-resize 1574x2259", // Fit proportionally, including enlarging small images.
      "-background white -alpha remove -alpha off",
      "-gravity center -extent 1654x2339", // Center on the white A4 canvas.
      "-units PixelsPerInch -density 200", // Set the physical PDF page size.
      "-compress JPEG -quality 85",
      "/output/document.pdf",
    ].join(" "),
  })
}

type ConversionTask =
  | {
      operation: "convert"
      input: "import"
      input_format: string
      output_format: "pdf"
    }
  | {
      operation: "command"
      input: "import"
      engine: "imagemagick"
      command: "convert"
      arguments: string
    }

/** Shares import, PDF export and webhook routing between conversion tasks. */
async function createConversionJob(
  {
    originalName,
    readUrl,
    workflowInstanceId,
    writeUrl,
  }: CreatePdfConversionJobInput,
  conversionTask: ConversionTask
): Promise<string> {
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
        convert: conversionTask,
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

/** Single-quote one command argument, including embedded apostrophes. */
function quoteCommandArgument(value: string): string {
  return `'${value.replaceAll("'", "'\"'\"'")}'`
}
