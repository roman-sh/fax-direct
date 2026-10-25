import type { UpdateFaxTransmission } from "@/server/fax/fax-transmission.repository"
import type { FaxSessionFax } from "@/shared/session/fax-session.types"

/** Normalized final provider facts for the Workflow's D1 and session DO writes. */
export type FaxDeliveryCompletedPayload = {
  transmission: UpdateFaxTransmission
  fax: FaxSessionFax
}

/** Completion includes unsuccessful delivery; the payload determines the outcome. */
export const FAX_DELIVERY_COMPLETED_EVENT = "fax-delivery-completed"
