import { getCloudflareContext } from "@opennextjs/cloudflare"
import { z } from "zod"

import type { DeliveryConfirmationWorkflowResult } from "@/server/fax/delivery-confirmation.workflow"
import { FaxTransmissionRepository } from "@/server/fax/fax-transmission.repository"
import { getExistingFaxBrowserSessionId } from "@/server/session/fax-browser-session.service"

const confirmationRequestSchema = z.object({
  email: z.string().trim().email(),
})

/**
 * Email confirmation, from the browser's point of view:
 *
 * Enter email -> POST { email } -> wait while the Workflow prepares and sends
 * the confirmation -> receive Cloudflare's message ID. The request stays open
 * until sending is accepted or fails.
 *
 * This route coordinates the request; the Workflow owns fetching the delivery
 * details, rendering the HTML body, reading InterFAX's fax PDF, and sending it.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    // The signed cookie identifies the session whose delivered fax can be
    // emailed. A missing session requires the customer to refresh the page.
    const sessionId = await getExistingFaxBrowserSessionId()
    if (!sessionId) {
      return errorResponse("לא מצאנו את פרטי השליחה. רעננו את העמוד ונסו שוב.", 401)
    }

    // Invalid JSON and invalid/missing email addresses get the same response.
    // Validate and trim at this request boundary before starting a Workflow.
    const body = confirmationRequestSchema.safeParse(
      await request.json().catch(() => null)
    )
    if (!body.success) {
      return errorResponse("יש להזין כתובת דוא״ל תקינה.", 400)
    }

    const { env } = getCloudflareContext()
    // A session can have failed fax attempts followed by a successful one.
    // D1 supplies the most recently submitted transaction with provider status 0
    // (delivered), rather than simply whichever transaction was submitted last.
    const transmission = await new FaxTransmissionRepository(env.APP_DATABASE)
      .findDelivered(sessionId)

    if (!transmission) {
      return errorResponse("אישור מסירה זמין רק לאחר שהפקס נמסר בהצלחה.", 409)
    }

    // DELIVERY_CONFIRMATION_WORKFLOW is a binding configured in wrangler.jsonc.
    // It points to the exported DeliveryConfirmationWorkflow class. Calling
    // create() starts one execution (an "instance"). Each request gets an
    // automatically generated ID and can send
    // another confirmation, including to a different email address.
    //
    // `await create()` returns a handle to the running instance. The
    // subscription below waits for its email-sending result.
    // `params` becomes event.payload inside the Workflow's run() method.
    const workflow = await env.DELIVERY_CONFIRMATION_WORKFLOW.create({
      params: {
        transactionId: transmission.transactionId,
        email: body.data.email,
      },
    })

    // Subscribe to terminal events only: success, failure, or termination.
    // Events that occurred before subscribing are replayed too, covering a
    // Workflow that finishes before this call.
    //
    // `using` disposes the subscription when this try block exits. The Workflow
    // runs independently of the subscription's lifetime.
    using subscription = await workflow.subscribe({
      filter: ["workflow_completed", "workflow_errored", "workflow_terminated"],
    })

    // next() waits for one terminal event. Each Workflow step has its own
    // timeout; the HTTP request waits until a terminal event arrives.
    const completion = await subscription.next()

    // A completed Workflow carries the sending result. An ended subscription
    // or another terminal event is handled as a failed confirmation request.
    if (completion.done || completion.value.type !== "workflow_completed") {
      throw new Error(
        `Delivery confirmation Workflow ${workflow.id} did not complete successfully.`
      )
    }

    // output is whatever run() returned. Our contract is { messageId }, the
    // identifier returned by Cloudflare's EMAIL.send().
    const { messageId } = completion.value.output as DeliveryConfirmationWorkflowResult
    // The response confirms Cloudflare accepted the email. Subsequent delivery
    // can be checked by message ID in Email Sending activity.
    return Response.json({ messageId }, {
      headers: { "Cache-Control": "no-store" },
    })
  } catch (error) {
    // A Workflow failure arrives as an event above, where we throw; request
    // errors also reach here. One generic response lets the client show an
    // error and offer another request. Server logs retain the original details.
    // An ambiguous send failure or lost response may occur after acceptance.
    console.error("Could not send delivery confirmation.", error)
    return errorResponse("לא הצלחנו לשלוח את אישור המסירה בדוא״ל. נסו שוב.", 503)
  }
}

function errorResponse(message: string, status: number): Response {
  return Response.json({ message }, {
    status,
    headers: { "Cache-Control": "no-store" },
  })
}
