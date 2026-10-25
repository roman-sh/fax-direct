/**
 * Owns delivery from InterFAX submission through the final polling result.
 * Provider acceptance is not delivery confirmation. A manual resend restarts
 * this session-named Workflow and creates a new InterFAX transaction.
 */
import {
  WorkflowEntrypoint,
  type WorkflowEvent,
  type WorkflowStep,
} from "cloudflare:workers"

import {
  FAX_DELIVERY_COMPLETED_EVENT,
  type FaxDeliveryCompletedPayload,
} from "@/server/fax/fax-delivery.constants"
import { FaxTransmissionRepository } from "@/server/fax/fax-transmission.repository"
import { createInterfaxService } from "@/server/fax/interfax.service"
import { createR2InterfaxDocumentSource } from "@/server/fax/r2-interfax-document-source"
import {
  FAX_STATUS,
  PAYMENT_STATUS,
} from "@/shared/session/fax-session-status"
import type {
  FaxSessionFax,
  FaxSessionReadyDocument,
} from "@/shared/session/fax-session.types"

const FAX_POLLING_COORDINATOR_NAME = "global"

export type FaxDeliveryWorkflowParams = {
  sessionId: string
}

type FaxParams = {
  document: FaxSessionReadyDocument
  recipientE164: string
}

type ProviderSubmission = {
  transactionId: string
  submittedAt: string
}

/** Stays active until the fax is delivered or fails, not just until submission. */
export class FaxDeliveryWorkflow extends WorkflowEntrypoint<
  CloudflareEnv,
  FaxDeliveryWorkflowParams
> {
  async run(
    event: Readonly<WorkflowEvent<FaxDeliveryWorkflowParams>>,
    step: WorkflowStep
  ): Promise<void> {
    const { sessionId } = event.payload
    const sessionObject = this.env.FAX_SESSIONS.getByName(sessionId)
    // Final delivery outcome from polling, not the submission response/ID.
    // It remains undefined until completion arrives. If saving that outcome
    // fails, catch must preserve it rather than report a generic failure.
    let pollingResult: FaxSessionFax | undefined

    // The session DO owns the delivery inputs. Checkpointing them keeps one
    // execution consistent across resumptions; a manual restart loads the
    // customer's current document and recipient instead of reusing old inputs.
    const faxParams = await step.do("load-fax-params", async () => {
      const session = await sessionObject.getSession()

      if (session.payment?.status !== PAYMENT_STATUS.paid) {
        throw new Error(`Fax session ${sessionId} has not been paid.`)
      }

      // Document inspection and recipient validation complete before delivery
      // starts. The assertions express the session shape guaranteed by that flow.
      return {
        document: session.document as FaxSessionReadyDocument,
        recipientE164: session.recipient!.e164,
      } satisfies FaxParams
    })

    // Each new run starts with its own counters. Checkpointing the reset keeps
    // a resumed execution from erasing progress already recorded by polling.
    // This write is silent: only delivery updates such as `queued` or `failed`
    // should release the browser's send/retry loading state.
    await step.do("reset-fax-progress", async () => {
      await sessionObject.resetFaxProgress(faxParams.document.pageCount)
    })

    try {
      const providerSubmission = await step.do(
        "submit-to-interfax",
        {
          // A lost response does not prove InterFAX rejected the fax. Retrying
          // submission automatically could send it twice; resending is manual.
          retries: { limit: 0, delay: 0 },
        },
        async () => {
          const document = await createR2InterfaxDocumentSource(
            this.env.FAX_DOCUMENTS,
            faxParams.document
          )
          const submissionResult = await createInterfaxService(this.env).sendFax({
            document,
            faxNumber: faxParams.recipientE164,
            reference: sessionId,
          })

          return {
            transactionId: submissionResult.transactionId,
            submittedAt: new Date().toISOString(),
          } satisfies ProviderSubmission
        }
      )

      // Publish `queued` before the D1 insert makes this fax visible to polling,
      // so a newer polling update cannot be overwritten by this initial state.
      await step.do("mark-queued", async () => {
        await sessionObject.updateFax({
          status: FAX_STATUS.QUEUED,
          pagesSent: 0,
          pagesSubmitted: faxParams.document.pageCount,
          error: null,
        })
      })

      // The global poller discovers active faxes in D1. Each submission has its
      // own transaction row, including manual resends of the same session.
      await step.do("store-transmission", async () => {
        await new FaxTransmissionRepository(this.env.APP_DATABASE).create({
          transactionId: providerSubmission.transactionId,
          sessionId,
          pagesSubmitted: faxParams.document.pageCount,
          pagesSent: 0,
          submittedAt: providerSubmission.submittedAt,
        })
      })

      // Ensure the shared polling DO has an alarm scheduled. It updates page
      // progress in the session DO and signals this Workflow on a final result.
      await step.do("start-polling", async () => {
        await this.env.FAX_POLLING_COORDINATOR
          .getByName(FAX_POLLING_COORDINATOR_NAME)
          .managePolling()
      })

      // Polling sends this event only for a final provider result, including
      // delivery failure. Waiting suspends durably; the default timeout is 24h.
      const completion = await step.waitForEvent<FaxDeliveryCompletedPayload>(
        "wait-for-delivery",
        { type: FAX_DELIVERY_COMPLETED_EVENT }
      )
      pollingResult = completion.payload.fax

      // A final provider status removes this row from active polling. Save it
      // in its own durable step so D1 retries cannot repeat fax submission,
      // and the Workflow cannot complete successfully before D1 is finalized.
      await step.do("finalize-transmission", async () => {
        await new FaxTransmissionRepository(this.env.APP_DATABASE).update(
          providerSubmission.transactionId,
          completion.payload.transmission
        )
      })

      // Preserve the provider's exact page counts and failure reason. Receiving
      // the completion event does not by itself mean delivery succeeded.
      await step.do("publish-delivery-result", async () => {
        await sessionObject.updateFax(completion.payload.fax)
      })
    } catch (error) {
      console.error("fax_delivery_failed", {
        sessionId,
        error: readErrorMessage(error),
      })

      // Orchestration errors need a browser-facing failure even when InterFAX
      // supplied no final result. Checkpoint this notification separately so
      // retrying the state write never repeats the actual fax submission.
      await step.do("publish-delivery-failure", async () => {
        const { fax } = await sessionObject.getSession()
        // A recorded delivery confirmation takes precedence over a later error.
        if (fax?.status === FAX_STATUS.DELIVERED) return

        // Polling owns sent-page progress; null means no count is available yet.
        const pagesSent = fax?.pagesSent ?? null

        // Prefer a known provider outcome if its original state write failed.
        // Otherwise report `UNKNOWN_FAILURE` with the document's total and any
        // known sent count. updateFax saves the DO and notifies its WebSockets.
        await sessionObject.updateFax(
          pollingResult ?? {
            status: FAX_STATUS.FAILED,
            pagesSent,
            pagesSubmitted: faxParams.document.pageCount,
            error: "UNKNOWN_FAILURE",
          }
        )
      })

      // The retry endpoint permits restarting an `errored` Workflow.
      throw error
    }

    if (pollingResult.status === FAX_STATUS.FAILED) {
      // The provider failure is already saved in the DO. Throw outside catch
      // and step.do to make the Workflow retryable by the customer without
      // overwriting the failure reason or retrying any provider request.
      throw new Error(`Fax delivery failed: ${pollingResult.error}`)
    }
  }
}

/** JavaScript permits throwing values other than Error instances. */
function readErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
