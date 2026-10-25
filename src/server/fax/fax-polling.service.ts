/**
 * Polls active InterFAX transactions as one batch. Intermediate progress goes
 * to D1 and the session DO; final results go to the fax-delivery Workflow for
 * durable finalization. The polling coordinator owns alarm scheduling.
 */
import {
  FAX_DELIVERY_COMPLETED_EVENT,
  type FaxDeliveryCompletedPayload,
} from "@/server/fax/fax-delivery.constants"
import {
  isUndocumentedFailureStatus,
  mapInterfaxFaxToSessionFax,
  mapInterfaxFaxToTransmissionUpdate,
} from "@/server/fax/fax-polling.mapper"
import { FaxTransmissionRepository } from "@/server/fax/fax-transmission.repository"
import type { FaxTransmissionRow } from "@/server/fax/fax-transmission.schema"
import {
  createInterfaxService,
  type InterfaxService,
} from "@/server/fax/interfax.service"
import type { InterfaxFax } from "@/server/fax/interfax.schema"

type FaxPollingEnvironment = Pick<
  CloudflareEnv,
  | "APP_DATABASE"
  | "FAX_SESSIONS"
  | "FAX_DELIVERY_WORKFLOW"
  | "INTERFAX_USERNAME"
  | "INTERFAX_PASSWORD"
>

/** Creates one polling service from the Worker's application bindings. */
export function createFaxPollingService(
  env: FaxPollingEnvironment
): FaxPollingService {
  return new FaxPollingService(
    new FaxTransmissionRepository(env.APP_DATABASE),
    createInterfaxService(env),
    env.FAX_SESSIONS,
    env.FAX_DELIVERY_WORKFLOW
  )
}

/** Runs one provider polling pass; it does not own alarm scheduling. */
export class FaxPollingService {
  constructor(
    private readonly transmissions: FaxTransmissionRepository,        // D1 rows
    private readonly interfax: InterfaxService,                       // The InterFAX API client
    private readonly sessions: FaxPollingEnvironment["FAX_SESSIONS"], // durable object's data
    private readonly deliveryWorkflows: FaxPollingEnvironment["FAX_DELIVERY_WORKFLOW"]
  ) {}

  /**
   * Reads every active D1 row, requests their statuses in one InterFAX call,
   * and synchronizes every result. The return value tells the coordinator
   * whether another polling alarm is needed.
   * Transmission: row in D1; Transaction: fax object from interfax api;
   */
  async poll(): Promise<boolean> {
    // collect rows in active(processing) state from D1 to poll
    const active = await this.transmissions.findProcessing()

    if (!active.length) {
      return false  // stops polling
    }

    // fetches transactions(faxes) from interfax api
    const providerFaxes = await this.interfax.getFaxes(
      active.map(({ transactionId }) => transactionId)  // array of transactionIds
    )

    // creates a map of transactionIds to transaction objects for O(1) lookup
    const providerFaxById = new Map(
      providerFaxes.map((fax) => [String(fax.id), fax])
    )

    for (const transmission of active) {
      const providerFax = providerFaxById.get(transmission.transactionId)

      if (!providerFax) {
        console.error("interfax_transaction_omitted", {
          sessionId: transmission.sessionId,
          transactionId: transmission.transactionId,
        })
        continue
      }

      try {
        await this.synchronizeTransmission(transmission, providerFax)
      } catch (error) {
        // One fax must not prevent unrelated transactions in the same provider
        // batch from advancing. Its unchanged D1 row remains active and will be
        // retried during the next polling pass.
        console.error("fax_transmission_sync_failed", {
          sessionId: transmission.sessionId,
          transactionId: transmission.transactionId,
          error: readErrorMessage(error),
        })
      }
    }

    return !!(await this.transmissions.findProcessing()).length
  }

  /**
   * Persists intermediate progress and signals final results. Only the delivery
   * Workflow marks D1 final, so polling continues until that durable write
   * succeeds. A failed signal leaves the row active for the next polling pass.
   */
  private async synchronizeTransmission(
    transmission: FaxTransmissionRow,
    providerFax: InterfaxFax
  ): Promise<void> {
    const transmissionUpdate = mapInterfaxFaxToTransmissionUpdate(providerFax)

    if (isUndocumentedFailureStatus(providerFax.status)) {
      console.warn("interfax_undocumented_final_status", {
        sessionId: transmission.sessionId,
        transactionId: transmission.transactionId,
        providerStatus: providerFax.status,
      })
    }

    const faxState = mapInterfaxFaxToSessionFax(providerFax)

    // InterFAX uses 0 for delivery, positive codes for final failure, and
    // negative codes for ongoing processing/transmission.
    if (providerFax.status >= 0) {
      // The Workflow owns both final writes. Include D1 provider facts as well
      // as the browser-facing result; it already knows its transaction ID.
      const workflow = await this.deliveryWorkflows.get(transmission.sessionId)
      await workflow.sendEvent({
        type: FAX_DELIVERY_COMPLETED_EVENT,
        payload: {
          transmission: transmissionUpdate,
          fax: faxState,
        } satisfies FaxDeliveryCompletedPayload,
      })
      logFinalProviderDiagnostics(transmission, providerFax)
      return
    }

    // Intermediate updates reach the browser without waking the Workflow.
    // Save the DO first so a failed notification can be retried by polling.
    await this.sessions
      .getByName(transmission.sessionId)
      .updateFax(faxState)
    await this.transmissions.update(
      transmission.transactionId,
      transmissionUpdate
    )
  }
}

// -----------------------------------------------------------------------------
// HELPERS
// -----------------------------------------------------------------------------

/** Logs useful final diagnostics without persisting provider-only metadata. */
function logFinalProviderDiagnostics(
  transmission: FaxTransmissionRow,
  providerFax: InterfaxFax
): void {
  console.info("interfax_transaction_completed", {
    sessionId: transmission.sessionId,
    transactionId: transmission.transactionId,
    providerStatus: providerFax.status,
    duration: providerFax.duration,
    units: providerFax.units,
    remoteCSID: providerFax.remoteCSID,
  })
}

/** Produces a stable structured-log value for an arbitrary thrown value. */
function readErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
