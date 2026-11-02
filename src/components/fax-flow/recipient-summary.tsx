import { parsePhoneNumberFromString } from "libphonenumber-js/max"
import { Pencil, Phone } from "lucide-react"

import { SummaryAction } from "@/components/fax-flow/summary-action"
import type { FaxSessionRecipient } from "@/shared/session/fax-session.types"

export function RecipientSummary({
  recipient,
  onEdit,
  disabled = false,
}: {
  recipient: FaxSessionRecipient
  onEdit?: () => void
  disabled?: boolean
}) {
  const formatted = parsePhoneNumberFromString(recipient.e164)?.formatNational()
    ?? recipient.displayValue

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-3 rounded-xl border border-border bg-muted/30 p-3">
      <div className="flex min-w-0 flex-[1_1_10rem] items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-card text-brand ring-1 ring-border">
          <Phone aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">מספר הפקס של הנמען</p>
          <bdi dir="ltr" data-clarity-mask="true" className="font-mono text-sm font-medium">{formatted}</bdi>
        </div>
      </div>
      {onEdit ? <SummaryAction disabled={disabled} onClick={onEdit} label="שינוי מספר הפקס" text="עריכה" className="ms-auto">
        <Pencil aria-hidden="true" className="size-3.5" />
      </SummaryAction> : null}
    </div>
  )
}
