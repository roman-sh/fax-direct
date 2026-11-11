import "server-only"

import { getCloudflareContext } from "@opennextjs/cloudflare"

import { PAYMENT_COMPLETED_EVENT } from "@/server/payment/payment.constants"
import { PaymentRepository } from "@/server/payment/payment.repository"
import type { PaymentWorkflowParams } from "@/server/payment/payment.workflow"
import type { PaymentMethod } from "@/shared/payment/payment-method"
import { PAYMENT_STATUS } from "@/shared/session/fax-session-status"

/** Creates or restarts the session's durable payment Workflow. */
export async function startFaxPayment(
  sessionId: string,
  method: PaymentMethod
): Promise<void> {
  const { env } = getCloudflareContext()
  const payment = await new PaymentRepository(
    env.APP_DATABASE
  ).findBySessionId(sessionId)

  switch (payment?.status) {
    // The browser reuses pending checkout URLs and hides payment once paid.
    // Repeated creation requests must not replace either stored sale.
    case PAYMENT_STATUS.pending:
    case PAYMENT_STATUS.paid:
      return

    // A failed payment already has a Workflow instance under this session ID.
    // Restarting it from the beginning creates the customer's new attempt.
    case PAYMENT_STATUS.failed: {
      const workflow = await env.PAYMENT_WORKFLOW.get(sessionId)
      await workflow.restart()
      return
    }

    // Without a D1 sale, the Workflow distinguishes a first Pay request from
    // an active or failed creation: create, leave running, or restart.
    case undefined: {
      let workflow: WorkflowInstance

      try {
        // Cloudflare throws instead of returning null when instance doesn't exist.
        workflow = await env.PAYMENT_WORKFLOW.get(sessionId)
      } catch {
        // createBatch guarantees a concurrent create with this ID is safely skipped.
        await env.PAYMENT_WORKFLOW.createBatch([
          {
            id: sessionId,
            params: {
              sessionId,
              method,
            } satisfies PaymentWorkflowParams,
          },
        ])
        return
      }

      const { status } = await workflow.status()

      // Restart only failed workflow
      if (status === "errored") {
        await workflow.restart()
      }

      // Ignore the request for all other states
      return
    }

    default:
      throw new Error("Unsupported payment status.")
  }
}

/**
 * Delivers a successful webhook to the session's existing payment Workflow.
 *
 * @param sessionId - Fax session ID echoed in PayMe's transaction_id field.
 * @returns Resolves when the event is accepted, or payment is already recorded.
 * @throws If the existing Workflow cannot receive the event, allowing PayMe retry.
 */
export async function signalPaymentCompleted(
  sessionId: string
): Promise<void> {
  const { env } = getCloudflareContext()
  const payment = await new PaymentRepository(
    env.APP_DATABASE
  ).findBySessionId(sessionId)

  // Repeated callbacks need no work after the durable paid step completes.
  if (payment?.status === PAYMENT_STATUS.paid) {
    return
  }

  // The Workflow exists before PayMe is contacted. An early webhook can arrive
  // before D1 persistence or the wait step; Cloudflare buffers its event.
  const workflow = await env.PAYMENT_WORKFLOW.get(sessionId)

  await workflow.sendEvent({
    type: PAYMENT_COMPLETED_EVENT,
    payload: null,
  })
}
