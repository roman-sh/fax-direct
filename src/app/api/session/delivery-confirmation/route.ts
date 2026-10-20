import { getCloudflareContext } from "@opennextjs/cloudflare"

import { createR2DocumentUrls } from "@/server/document/r2-document-urls"
import type { DeliveryConfirmationWorkflowResult } from "@/server/fax/delivery-confirmation.workflow"
import { FaxTransmissionRepository } from "@/server/fax/fax-transmission.repository"
import { getExistingFaxBrowserSessionId } from "@/server/session/fax-browser-session.service"

/**
 * Download preparation, from the browser's point of view:
 *
 * Click -> POST -> wait while the Workflow prepares the PDF -> receive a URL.
 * The request stays open until preparation succeeds or fails. We do not store
 * preparation status in the session or send progress through its WebSocket.
 *
 * This route coordinates the request; the Workflow owns the preparation steps.
 * The PDF contains delivery details only; it does not include the fax pages.
 */
export async function POST(): Promise<Response> {
  try {
    // The signed cookie identifies the session. The request has no body: the
    // browser cannot choose another customer's session or InterFAX transaction.
    // Unlike session creation, this must not create a session if none exists.
    const sessionId = await getExistingFaxBrowserSessionId()
    if (!sessionId) {
      return errorResponse("לא מצאנו את פרטי השליחה. רעננו את העמוד ונסו שוב.", 401)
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
    // create() starts one execution (an "instance") of that class, not a new
    // definition. With no explicit ID, every request gets a fresh instance.
    //
    // `await create()` waits for creation, NOT for the PDF to be ready. Its
    // return value is a handle used to communicate with that running instance.
    // `params` becomes event.payload inside the Workflow's run() method.
    const workflow = await env.DELIVERY_CONFIRMATION_WORKFLOW.create({
      params: {
        transactionId: transmission.transactionId,
      },
    })

    // Subscribe to terminal events only: success, failure, or termination.
    // Earlier step/progress events are irrelevant to this download request.
    // Events that occurred before subscribing are replayed too, so we cannot
    // miss completion just because a fast Workflow finished before this call.
    //
    // `using` is TypeScript resource cleanup, not a React hook. Leaving this
    // try block (returning or throwing) automatically disposes the subscription.
    // Disposing stops listening; it does not terminate the Workflow itself.
    using subscription = await workflow.subscribe({
      filter: ["workflow_completed", "workflow_errored", "workflow_terminated"],
    })

    // next() waits for the next matching event without polling in a loop.
    // We only need one event because the filter contains terminal events only.
    // Workflow step timeouts limit individual steps, not the whole HTTP request
    // or time spent queued. There is deliberately no separate request timer.
    const completion = await subscription.next()

    // `done` means the subscription ended without another event. Otherwise
    // `value` contains the event. Only workflow_completed carries our result;
    // an errored/terminated instance must not produce a download link.
    if (completion.done || completion.value.type !== "workflow_completed") {
      throw new Error(
        `Delivery confirmation Workflow ${workflow.id} did not complete successfully.`
      )
    }

    // output is whatever run() returned, not the PDF bytes. Our contract is
    // { objectKey }, identifying the final PDF in private R2 storage. The `as`
    // annotation tells TypeScript that contract; it does not transform the data.
    const { objectKey } = completion.value.output as DeliveryConfirmationWorkflowResult
    // The signed GET URL grants temporary access to that one private object.
    // The signing helper also produces a PUT URL, but we return only the GET URL.
    const { readUrl } = await createR2DocumentUrls(objectKey, env)

    // Returning JSON does not itself open a browser download. The button
    // handler reads this URL and starts the download. R2 attachment metadata
    // (set when storing the PDF) will tell the browser to download rather than
    // display it. The browser's settings decide whether to show a save dialog.
    return Response.json({ url: readUrl }, {
      headers: { "Cache-Control": "no-store" },
    })
  } catch (error) {
    // A Workflow step failure arrives as an event above, where we throw; request
    // and signing errors also reach here. One generic response lets the client
    // show an error and enable the button for a new preparation request. Keep
    // the actual exception in server logs without exposing it to the browser.
    console.error("Could not prepare delivery confirmation.", error)
    return errorResponse("לא הצלחנו להכין את אישור המסירה. נסו שוב.", 503)
  }
}

function errorResponse(message: string, status: number): Response {
  return Response.json({ message }, {
    status,
    headers: { "Cache-Control": "no-store" },
  })
}
