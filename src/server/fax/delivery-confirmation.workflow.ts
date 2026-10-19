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
    await step.do("render-confirmation-html", STEP_CONFIG, async () => {
      return renderDeliveryConfirmationHtml(fax)
    })

    // The remaining steps deliberately throw until connected. For this review
    // checkpoint, execution stops at conversion instead of returning a fake PDF.
    await step.do("convert-html-to-pdf", STEP_CONFIG, async () => {
      // TODO: Use the HTML step's result as input to Cloudflare Browser Run.
      // Verify how the converter resolves /fax-direct-logo.png from HTML input;
      // unlike the website preview, HTML alone has no site origin for that path.
      throw new Error("Confirmation PDF conversion is not implemented.")
    })

    await step.do("merge-fax-pages", STEP_CONFIG, async () => {
      // TODO: Retrieve the actual InterFAX pages and append after the confirmation.
      throw new Error("Confirmation PDF merging is not implemented.")
    })

    // Once connected, this step will write the finished PDF to private R2 and
    // return { objectKey }. Keep intermediate PDFs in R2 as well and pass keys
    // between steps instead of making large document bytes part of checkpoints.
    //
    // Returning this promise makes its result the result of run(). Cloudflare
    // then emits workflow_completed with that value as output. An uncaught step
    // error instead fails the instance and produces a workflow_errored event.
    return step.do(
      "store-confirmation",
      STEP_CONFIG,
      async (): Promise<DeliveryConfirmationWorkflowResult> => {
        // TODO: Save in private R2 with PDF/attachment metadata and return its key.
        throw new Error("Confirmation PDF storage is not implemented.")
      }
    )
  }
}
