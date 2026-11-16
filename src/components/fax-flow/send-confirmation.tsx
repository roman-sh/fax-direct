"use client"

import { useId, useState } from "react"
import { useIsPresent } from "motion/react"
import { Send } from "lucide-react"

import { PaymentMethodBadges } from "@/components/payment-method-badges"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"
import { formatFaxQuote } from "@/lib/format-fax-quote"
import { cn } from "@/lib/utils"
import type { FaxSessionQuote } from "@/shared/session/fax-session.types"

/** Shared by the combined card and the older standalone preview. */
export function SendConfirmation({
  quote,
  isSending,
  sendError,
  onSend,
  isPaid = false,
  includeCreditCard = true,
  className,
}: {
  quote: FaxSessionQuote | null
  isSending: boolean
  sendError: string | null
  onSend: () => void
  isPaid?: boolean
  includeCreditCard?: boolean
  className?: string
}) {
  const acknowledgmentId = useId()
  const explanationId = useId()
  const headingId = useId()
  const [acknowledged, setAcknowledged] = useState(false)
  const isPresent = useIsPresent()
  // Exiting panels remain mounted briefly for Motion. They must not send an
  // old confirmation after the user has started editing another detail.
  const canSend = isPresent && !isSending &&
    (isPaid || (quote !== null && acknowledged))

  return (
    <section
      aria-labelledby={headingId}
      aria-hidden={!isPresent}
      inert={!isPresent}
      className={cn("flex h-full flex-col justify-center gap-4 rounded-2xl border border-border p-4 sm:p-5", className)}
    >
      <div className="flex flex-col gap-2">
        <h3 id={headingId} className="text-base font-semibold">
          {isPaid ? "שליחה חוזרת" : "תשלום לאחר המסירה"}
        </h3>
        <p id={explanationId} className="text-sm leading-6 text-muted-foreground">
          {isPaid ? "התשלום כבר הושלם. אין צורך בתשלום נוסף." : <>
            הפקס יישלח כעת. לאחר מסירה מוצלחת יש להשלים את התשלום.
            אם הפקס לא יימסר, לא יידרש תשלום.
          </>}
        </p>
        {!isPaid ? <PaymentMethodBadges includeCreditCard={includeCreditCard} /> : null}
      </div>
      <div className="flex items-start gap-2">
        {!isPaid ? <Checkbox
          id={acknowledgmentId}
          checked={acknowledged}
          onCheckedChange={setAcknowledged}
          disabled={!quote || isSending || !isPresent}
          aria-describedby={explanationId}
          className="mt-0.5 size-5 border-foreground bg-card text-foreground data-checked:border-foreground data-checked:bg-card data-checked:text-foreground"
        /> : null}
        <div className="grid min-w-0 flex-1 gap-4">
          {!isPaid ? <Label htmlFor={acknowledgmentId} className="block cursor-pointer leading-6">
            ברור לי שלאחר המסירה עליי לשלם{" "}
            <bdi dir="ltr" className="whitespace-nowrap tabular-nums">{formatFaxQuote(quote)}</bdi>.
          </Label> : null}
          <Button
            type="button"
            size="lg"
            disabled={!canSend}
            aria-busy={isSending}
            onClick={() => { if (canSend) onSend() }}
            className="h-11 w-fit max-w-full"
          >
            {isSending ? <>
              <Spinner data-icon="inline-start" />
              שולחים…
            </> : <>
              שליחת הפקס
              <Send data-icon="inline-end" />
            </>}
          </Button>
          {sendError ? <p role="alert" className="text-sm text-destructive">{sendError}</p> : null}
        </div>
      </div>
    </section>
  )
}
