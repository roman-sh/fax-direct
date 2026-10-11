"use client"

import { Popover } from "@base-ui/react/popover"

import { trackOtherPaymentMethodRequest } from "@/lib/clarity"

/**
 * Offers an honest availability notice while measuring interest in other methods.
 *
 * @returns A link-style trigger and explanatory popover; clicks record a Clarity
 * event but never create a sale, change checkout, or redirect the customer.
 */
export function OtherPaymentMethodsPopover() {
  return (
    <Popover.Root>
      <Popover.Trigger
        type="button"
        onClick={trackOtherPaymentMethodRequest}
        className="text-sm text-muted-foreground underline decoration-border underline-offset-4 transition-colors hover:text-brand focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
      >
        רוצים לשלם בדרך אחרת?
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="top" sideOffset={8} className="z-50">
          <Popover.Popup
            dir="rtl"
            className="max-w-[min(90vw,22rem)] rounded-xl border border-border bg-popover p-4 text-popover-foreground shadow-lg outline-none"
          >
            <Popover.Title className="text-sm font-semibold">
              אמצעי תשלום נוספים
            </Popover.Title>
            <Popover.Description className="mt-1 text-sm text-muted-foreground">
              כרגע ניתן לשלם בביט בלבד. אנחנו שוקלים להוסיף אמצעי תשלום נוספים.
            </Popover.Description>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
