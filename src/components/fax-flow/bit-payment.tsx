import { Lock } from "lucide-react"

import { OtherPaymentMethodsPopover } from "@/components/fax-flow/other-payment-methods-popover"

type BitPaymentProps = {
  checkoutUrl: string
  /** Inert iframe content for /dev/cards; production leaves this unset. */
  previewCheckoutHtml?: string
}

/**
 * Presents Israel's Bit checkout without coupling it to the delivery summary.
 *
 * @param props - Saved checkout URL and optional inert content for UI previews.
 * @returns Hosted Bit checkout with payment-method and security notes.
 * PayMe controls the frame's QR/deep-link content; no QR is extracted or cropped.
 */
export function BitPayment({
  checkoutUrl,
  previewCheckoutHtml,
}: BitPaymentProps) {
  return (
    // On wide cards, share the parent's two rows: checkout beside the summary,
    // then links beneath it. This aligns the summary with the frame, not its footer.
    <section
      aria-label="תשלום באמצעות Bit"
      className="mx-auto grid min-w-0 w-full max-w-80 gap-3 @[42rem]/payment:col-start-2 @[42rem]/payment:row-span-2 @[42rem]/payment:row-start-1 @[42rem]/payment:grid-rows-subgrid"
    >
      {/* Stacked checkout stays square up to 320px; wide layouts align with the summary. */}
      <div className="relative aspect-square min-w-0 w-full @[42rem]/payment:aspect-auto @[42rem]/payment:h-full @[42rem]/payment:min-h-60">
        {/* Keep the frame visible; PayMe owns failed-attempt and QR recovery. */}
        <iframe
          src={checkoutUrl}
          srcDoc={previewCheckoutHtml}
          title="תשלום באמצעות Bit"
          allow="payment"
          className="absolute inset-0 block h-full min-w-0 w-full rounded-2xl border-0 bg-white"
        />
      </div>
      <div className="text-center">
        <OtherPaymentMethodsPopover />
        <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
          <Lock className="size-3" aria-hidden="true" />
          תשלום מאובטח באמצעות PayMe
        </p>
      </div>
    </section>
  )
}
