import { getCloudflareContext } from "@opennextjs/cloudflare"

import { getMarketConfig } from "@/server/config/market-config.service"
import type { FaxDeliveryWorkflowParams } from "@/server/fax/fax-delivery.workflow"

export class FaxPaymentRequiredError extends Error {}

/**
 * Initial submission and manual resending use distinct operations:
 *   POST /api/session/fax       -> scheduleFaxDelivery(): create the first run.
 *   POST /api/session/fax/retry -> retryFaxDelivery(): restart an existing run.
 *
 * The session ID is also the Workflow ID. Initial sending cannot create a
 * second instance with that ID; manual retry must find an existing instance.
 *
 * Scheduling does not change session DO state. The browser tracks loading
 * locally until a delivery update or HTTP error, so refreshing during setup
 * can expose the send/retry action again. Repeated initial creation is rejected,
 * and retry requires an `errored` or `terminated` Workflow. The status check
 * and restart are separate calls, not a lock against overlapping retry requests.
 */

/** Creates the session's first fax-delivery Workflow; it does not handle retries. */
export async function scheduleFaxDelivery(
  sessionId: string
): Promise<void> {
  const { env } = getCloudflareContext()
  await guardFaxPaymentPolicy(sessionId, env)
  await env.FAX_DELIVERY_WORKFLOW.create({
    id: sessionId,
    params: { sessionId } satisfies FaxDeliveryWorkflowParams,
  })
}

/** Restarts a failed fax-delivery Workflow; it never creates a new instance. */
export async function retryFaxDelivery(
  sessionId: string
): Promise<void> {
  const { env } = getCloudflareContext()
  await guardFaxPaymentPolicy(sessionId, env)
  // get() throws for a missing instance: retry must not become an initial send.
  const workflow = await env.FAX_DELIVERY_WORKFLOW.get(sessionId)
  const { status } = await workflow.status()

  // Workflow execution status governs restart eligibility, not a D1 fax row.
  // Restarting an active or completed instance could send another fax.
  if (status !== "errored" && status !== "terminated") {
    throw new Error(`Cannot retry fax delivery while Workflow status is ${status}.`)
  }

  // Restart clears checkpoints: this is a new submission with current session
  // inputs, not a continuation of the previous provider transmission.
  await workflow.restart()
}

/** Enforces the market's payment policy before a browser request starts delivery. */
async function guardFaxPaymentPolicy(
  sessionId: string,
  env: Pick<CloudflareEnv, "MARKET_CONFIG" | "FAX_SESSIONS">
): Promise<void> {
  const { payment } = await getMarketConfig("IL", env.MARKET_CONFIG)
  if (payment.allowPayAfterDelivery) return

  const session = await env.FAX_SESSIONS.getByName(sessionId).getSession()
  if (!session.payment.isPaid) {
    throw new FaxPaymentRequiredError("Payment is required before fax delivery.")
  }
}
