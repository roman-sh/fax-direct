import { CheckCircle2, Lock } from "lucide-react"

import { OtherPaymentMethodsPopover } from "@/components/fax-flow/other-payment-methods-popover"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"

type BitPaymentProps = {
  checkoutUrl: string | null
  isPaid: boolean
  isFailed: boolean
  error: string | null
  canRetry: boolean
  onRetry: () => void
}

/**
 * Presents Israel's Bit checkout without coupling it to the delivery summary.
 *
 * @param props - Saved checkout URL, payment state and an explicit retry action.
 * @returns Hosted Bit checkout or its loading, failure and paid placeholders.
 * PayMe controls the frame's QR/deep-link content; no QR is extracted or cropped.
 */
export function BitPayment({
  checkoutUrl,
  isPaid,
  isFailed,
  error,
  canRetry,
  onRetry,
}: BitPaymentProps) {
  const failureMessage =
    error ?? (isFailed ? "התשלום לא הושלם. אפשר לנסות שוב." : null)

  return (
    // On wide cards, share the parent's two rows: checkout beside the summary,
    // then links beneath it. This aligns the summary with the frame, not its footer.
    <section
      aria-label="תשלום באמצעות Bit"
      className="grid min-w-0 w-full gap-3 @[42rem]/payment:col-start-2 @[42rem]/payment:row-span-2 @[42rem]/payment:row-start-1 @[42rem]/payment:grid-rows-subgrid"
    >
      {/* The wrapper reserves 240px of height in stacked layouts (up to 320px wide).
          The frame fills only that box, leaving a separate row for the notes.
          Side-by-side layouts keep the existing summary-aligned height and
          240px minimum; the fixed height does not constrain desktop checkout. */}
      <div className="relative h-60 min-w-0 w-full @[42rem]/payment:h-full @[42rem]/payment:min-h-60">
        {checkoutUrl && !failureMessage ? (
          <iframe
            src={checkoutUrl}
            title="תשלום באמצעות Bit"
            allow="payment"
            className="absolute inset-0 block h-full min-w-0 w-full rounded-2xl border-0 bg-white"
          />
        ) : (
          <div
            aria-busy={!isPaid && !failureMessage}
            className="absolute inset-0 flex h-full flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-muted/15 px-5 py-4 text-center"
          >
            {isPaid ? (
              <>
                <CheckCircle2 className="size-7 text-success" aria-hidden="true" />
                <p role="status" className="font-semibold text-success">
                  התשלום התקבל
                </p>
              </>
            ) : failureMessage ? (
              <>
                <p role="alert" className="text-sm text-destructive">
                  {failureMessage}
                </p>
                <Button type="button" disabled={!canRetry} onClick={onRetry}>
                  נסו שוב
                </Button>
              </>
            ) : (
              <>
                <Spinner className="size-6 text-brand" />
                <p role="status" className="text-sm text-muted-foreground">
                  פותחים תשלום בביט…
                </p>
              </>
            )}
          </div>
        )}
      </div>
      <div className="text-center">
        {!isPaid && <OtherPaymentMethodsPopover />}
        <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
          <Lock className="size-3" aria-hidden="true" />
          תשלום מאובטח באמצעות PayMe
        </p>
      </div>
    </section>
  )
}
