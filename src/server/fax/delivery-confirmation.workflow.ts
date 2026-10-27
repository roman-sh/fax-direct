import {
  WorkflowEntrypoint,
  type WorkflowEvent,
  type WorkflowStep,
  type WorkflowStepConfig,
} from "cloudflare:workers"

import { renderDeliveryConfirmationHtml } from "@/server/fax/delivery-confirmation.service"
import { deliveryConfirmationLogo } from "@/server/fax/delivery-confirmation-logo.generated"
import { createInterfaxService } from "@/server/fax/interfax.service"

// The endpoint validates the email and selects this session's delivered fax.
// Customers cannot supply an arbitrary InterFAX transaction ID.
export type DeliveryConfirmationWorkflowParams = {
  transactionId: string
  email: string
}

// Cloudflare acceptance is not confirmation of inbox delivery. The message ID
// identifies this send in Email Sending activity.
export type DeliveryConfirmationWorkflowResult = {
  messageId: string
}

// Each step gets one attempt. An ambiguous email-send failure must not
// automatically send another copy. A new customer request starts a new
// Workflow instance and can send another confirmation intentionally.
const STEP_CONFIG: WorkflowStepConfig = {
  retries: { limit: 0, delay: 0 },
  timeout: "30 seconds",
}

/**
 * Emails delivery details and the provider's rendered fax PDF on request.
 * This Workflow does not send faxes or alter their delivery/payment status.
 * Closing the browser request does not stop an already-running confirmation.
 */
export class DeliveryConfirmationWorkflow extends WorkflowEntrypoint<
  CloudflareEnv,
  DeliveryConfirmationWorkflowParams
> {
  async run(
    event: Readonly<WorkflowEvent<DeliveryConfirmationWorkflowParams>>,
    step: WorkflowStep
  ): Promise<DeliveryConfirmationWorkflowResult> {
    const { transactionId, email } = event.payload

    const fax = await step.do("fetch-interfax-data", STEP_CONFIG, async () => {
      return createInterfaxService(this.env).getFax(transactionId)
    })

    // The renderer checks successful delivery and formats the Hebrew details.
    // This HTML is the email body, not a generated confirmation PDF.
    const html = await step.do("render-confirmation-html", STEP_CONFIG, async () => {
      return renderDeliveryConfirmationHtml(fax, {
        format: "email",
        logoSrc: "cid:fax-direct-logo",
      })
    })

    // Read the provider's rendered fax, not the customer's original upload.
    // A stream checkpoint supports PDFs larger than the JSON step-result limit.
    // If InterFAX has deleted it, fail before sending without the promised
    // attachment. No additional copy is stored in our R2 bucket.
    const faxPdf = await step.do("fetch-fax-image", STEP_CONFIG, async () => {
      return createInterfaxService(this.env).getFaxImage(transactionId)
    })

    return step.do("send-confirmation-email", STEP_CONFIG, async () => {
      const content = await new Response(faxPdf).arrayBuffer()
      // Supply PNG bytes so the email binding encodes the image attachment correctly.
      const logoContent = Uint8Array.from(
        atob(deliveryConfirmationLogo.split(",")[1]),
        (character) => character.charCodeAt(0)
      )
      const { messageId } = await this.env.EMAIL.send({
        from: { email: "confirmations@fax.direct", name: "Fax Direct" },
        replyTo: "support@fax.direct",
        to: email,
        subject: `אישור מסירת פקס — ${transactionId} | Fax Direct`,
        html,
        text: `הפקס נמסר בהצלחה. מספר הנמען: ${fax.destinationFax}. עמודים שנמסרו: ${fax.pagesSent}. מזהה משלוח ב־InterFAX: ${transactionId}. עותק הפקס מצורף כקובץ PDF.`,
        attachments: [
          // Email clients resolve this Content-ID from the HTML image source.
          // The generated asset supplies the same PNG used by the PDF renderer.
          {
            filename: "fax-direct-logo.png",
            type: "image/png",
            disposition: "inline",
            contentId: "fax-direct-logo",
            content: logoContent,
          },
          {
            filename: `fax-${transactionId}.pdf`,
            type: "application/pdf",
            disposition: "attachment",
            content,
          },
        ],
      })

      return { messageId }
    })
  }
}
