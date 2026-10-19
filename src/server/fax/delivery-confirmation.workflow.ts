import {
  WorkflowEntrypoint,
  type WorkflowEvent,
  type WorkflowStep,
  type WorkflowStepConfig,
} from "cloudflare:workers"

import { renderDeliveryConfirmationHtml } from "@/server/fax/delivery-confirmation.service"
import { createInterfaxService } from "@/server/fax/interfax.service"

// Input passed by the endpoint's create({ params: ... }) call. The cookie and
// D1 lookup have already selected a successful fax before this execution starts.
export type DeliveryConfirmationWorkflowParams = {
  transactionId: string
}

// The endpoint receives this as the workflow_completed event's `output`.
// Return a storage key, not a signed URL that could expire, or the PDF bytes.
export type DeliveryConfirmationWorkflowResult = {
  objectKey: string
}

// Every step below receives this config. limit: 0 means one attempt and no
// automatic retry after an error. Another customer click starts a NEW instance.
// The 30-second timeout applies to EACH step's attempt, not the total Workflow.
// delay is required by the config type, but unused when there are no retries.
const STEP_CONFIG: WorkflowStepConfig = {
  retries: { limit: 0, delay: 0 },
  timeout: "30 seconds",
}

/**
 * The class is the Workflow definition; every create() call runs an instance.
 * worker.ts exports this class, and wrangler.jsonc connects it to the binding
 * used by the endpoint. The two generic types describe available bindings
 * (CloudflareEnv) and the input payload (DeliveryConfirmationWorkflowParams).
 *
 * This is separate from fax delivery: the fax has already been delivered.
 * Failure here only prevents confirmation generation; it cannot undo delivery.
 * The instance can keep running even if the browser closes its waiting request.
 */
export class DeliveryConfirmationWorkflow extends WorkflowEntrypoint<
  CloudflareEnv,
  DeliveryConfirmationWorkflowParams
> {
  async run(
    event: Readonly<WorkflowEvent<DeliveryConfirmationWorkflowParams>>,
    step: WorkflowStep
  ): Promise<DeliveryConfirmationWorkflowResult> {
    // Cloudflare calls run() for each instance. `event` carries its input;
    // `step` supplies durable operations such as step.do(). Environment bindings
    // (R2, provider secrets, etc.) are available through this.env when connected.
    const { transactionId } = event.payload

    // step.do(name, config, callback) executes the callback and persists its
    // successful return value as a checkpoint. The name identifies the step in
    // execution history and logs. `await` makes these steps run in order.
    //
    // When Cloudflare recovers the SAME instance, checkpointed steps can reuse
    // their results. A NEW instance does not inherit another instance's results.
    // Checkpoints do not guarantee external side effects happen exactly once;
    // actual provider/storage operations will still need replay-safe behavior.
    //
    // This first step reads metadata only, not the fax document. The transaction
    // ID comes from our D1 lookup; this GET cannot send another fax. Returning the
    // details checkpoints the provider response for the next rendering step.
    const fax = await step.do("fetch-interfax-data", STEP_CONFIG, async () => {
      return createInterfaxService(this.env).getFax(transactionId)
    })

    // Reuse the reviewed React template. The renderer requires status 0 before
    // producing a success confirmation, formats the dates/number, and returns
    // standalone HTML with inline styles. Cloudflare checkpoints that HTML here.
    const html = await step.do("render-confirmation-html", STEP_CONFIG, async () => {
      return renderDeliveryConfirmationHtml(fax)
    })

    // Each PDF step returns a fresh, unread stream. Cloudflare persists those
    // bytes and hands the next step a readable stream; they are not merely kept
    // in this execution's memory. Unlike ordinary step results, streamed results
    // can exceed 1 MiB, so we do not need intermediate files in our R2 bucket.
    //
    // BROWSER is a Cloudflare binding configured in wrangler.jsonc, not a browser
    // launched inside our Worker. quickAction sends the HTML to Cloudflare's
    // managed browser and returns a Response containing the generated PDF.
    //
    // Keep the relative logo path for the planned dev check. Raw HTML has no
    // website origin, so /fax-direct-logo.png may need a base URL at conversion.
    const coverPdf = await step.do("convert-html-to-pdf", STEP_CONFIG, async () => {
      const cover = await this.env.BROWSER.quickAction("pdf", {
        html,
        cacheTTL: 0,
        gotoOptions: { waitUntil: "networkidle0" },
        pdfOptions: {
          format: "a4",
          preferCSSPageSize: true,
          printBackground: true,
        },
      })

      if (!cover.ok || !cover.body) {
        throw new Error(`HTML-to-PDF conversion failed: HTTP ${cover.status}.`)
      }

      // Return the unread body, not the Response or an already-consumed stream.
      return cover.body
    })

    const faxPdf = await step.do(
      "fetch-interfax-pdf",
      STEP_CONFIG,
      async (): Promise<ReadableStream<Uint8Array>> => {
        // TODO: Retrieve this transaction's actual fax PDF and return its unread body.
        throw new Error("InterFAX PDF retrieval is not implemented.")
      }
    )

    const mergedPdf = await step.do(
      "merge-fax-pages",
      STEP_CONFIG,
      async (): Promise<ReadableStream<Uint8Array>> => {
        // TODO: Read coverPdf and faxPdf here, merge cover first, and return a NEW
        // unread stream. The input streams must not be reused after consumption.
        throw new Error("Confirmation PDF merging is not implemented.")
      }
    )

    // Only the final PDF reaches our R2 bucket. Returning its key becomes the
    // Workflow completion output, which the waiting endpoint signs for download.
    // The earlier placeholders prevent saving the cover as a completed report.
    return step.do("store-confirmation", STEP_CONFIG, async () => {
      const bytes = await new Response(mergedPdf).arrayBuffer()
      await this.env.FAX_DOCUMENTS.put(transactionId, bytes, {
        httpMetadata: {
          contentType: "application/pdf",
          contentDisposition: 'attachment; filename="delivery-confirmation.pdf"',
        },
      })

      return { objectKey: transactionId }
    })
  }
}
