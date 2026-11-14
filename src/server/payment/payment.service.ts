import "server-only"

import { getCloudflareContext } from "@opennextjs/cloudflare"

import { PAYMENT_COMPLETED_EVENT } from "@/server/payment/payment.constants"

/**
 * Delivers a successful webhook to the session's existing payment Workflow.
 *
 * @param workflowId - Workflow instance ID echoed in PayMe's transaction_id field.
 * @returns Resolves when the event is accepted or the workflow already completed.
 * @throws If the existing Workflow cannot receive the event, allowing PayMe retry.
 */
export async function signalPaymentCompleted(
  workflowId: string
): Promise<void> {
  const { env } = getCloudflareContext()

  // The Workflow exists before PayMe is contacted. An early webhook can arrive
  // before D1 persistence or the wait step; Cloudflare buffers its event.
  const workflow = await env.PAYMENT_WORKFLOW.get(workflowId)

  try {
    await workflow.sendEvent({
      type: PAYMENT_COMPLETED_EVENT,
      payload: null,
    })
  } catch (error) {
    // A completed workflow has already recorded payment. Other send failures
    // reach the webhook handler so PayMe can retry the callback.
    const { status } = await workflow.status()
    if (status !== "complete") throw error
  }
}
