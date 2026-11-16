"use client"

import { Dialog } from "@base-ui/react/dialog"
import { QrCode } from "lucide-react"
import Image from "next/image"
import { useState } from "react"

import { SendConfirmation } from "@/components/fax-flow/send-confirmation"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"
import type { FaxSessionQuote } from "@/shared/session/fax-session.types"

const methodButtonClass = "h-12 min-w-0 rounded-[6px]"

export function SendLayoutPayment({
  allowPayAfterDelivery,
  canSend,
  quote,
  live,
}: {
  allowPayAfterDelivery: boolean
  canSend: boolean
  quote: FaxSessionQuote | null
  live?: {
    isPaid: boolean
    isPreparing: boolean
    isSending: boolean
    sendError: string | null
    confirmationKey: string
    onPrepare: () => Promise<boolean>
    onSend: () => void
  }
}) {
  const [stage, setStage] = useState<"actions" | "methods" | "confirmation">("actions")
  const [showBit, setShowBit] = useState(false)
  const [sendPreviewed, setSendPreviewed] = useState(false)

  async function openConfirmation() {
    if (live && !(await live.onPrepare())) return
    setStage("confirmation")
  }

  if (stage === "actions") {
    return (
      <div className="flex flex-col items-center gap-1">
        <Button
          type="button"
          size="lg"
          disabled={!canSend || live?.isPreparing}
          onClick={live?.isPaid ? () => void openConfirmation() : () => setStage("methods")}
          className="h-12 w-full text-base font-semibold disabled:opacity-60"
        >
          {live?.isPaid ? "אישור ושליחה חוזרת" : "לתשלום ושליחה"}
        </Button>
        {allowPayAfterDelivery && !live?.isPaid && <Button
          type="button"
          variant="link"
          size="lg"
          disabled={!canSend || live?.isPreparing}
          onClick={() => void openConfirmation()}
          className="min-h-11 whitespace-normal text-muted-foreground underline decoration-border hover:text-foreground"
        >
          {live?.isPreparing ? <><Spinner data-icon="inline-start" /> מכינים את פרטי השליחה…</> : "אני מעדיף לשלם אחרי מסירת הפקס"}
        </Button>}
      </div>
    )
  }

  const back = (
    <Button
      type="button"
      variant="link"
      disabled={live?.isSending}
      onClick={() => {
        setStage("actions")
        setShowBit(false)
        setSendPreviewed(false)
      }}
      className="text-muted-foreground"
    >
      חזרה
    </Button>
  )

  if (stage === "confirmation") {
    return (
      <>
        <SendConfirmation
          key={live?.confirmationKey}
          quote={quote}
          isPaid={live?.isPaid}
          isSending={live?.isSending ?? false}
          sendError={live?.sendError ?? null}
          onSend={live?.onSend ?? (() => setSendPreviewed(true))}
          includeCreditCard={false}
          className="h-auto border-0 p-0 sm:p-0"
        />
        {sendPreviewed && <p role="status" className="text-sm text-muted-foreground">הדגמת השליחה הושלמה.</p>}
        <div className="flex justify-end">{back}</div>
      </>
    )
  }

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">בחרו אמצעי תשלום</h2>
        {back}
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Button
          type="button"
          className={cn(methodButtonClass, "bg-[#00353b] hover:bg-[#00464d]")}
          aria-expanded={showBit}
          aria-controls={showBit ? "preview-bit-payment" : undefined}
          disabled={Boolean(live)}
          onClick={() => setShowBit((open) => !open)}
        >
          <Image src="/payment-methods/bit-light.svg" alt="bit" width={34} height={19} />
        </Button>
        <WalletPreview
          name="Apple Pay"
          logo="/payment-methods/apple-pay.svg"
          width={50}
          displayOnly={Boolean(live)}
          className="border-black bg-black hover:bg-neutral-800 dark:border-white/25 dark:bg-black dark:hover:bg-neutral-800 [&_img]:invert"
        />
        <WalletPreview
          name="Google Pay"
          logo="/payment-methods/google-pay.svg"
          width={54}
          displayOnly={Boolean(live)}
          className="bg-white hover:bg-neutral-100 dark:bg-white dark:hover:bg-neutral-100"
        />
      </div>
      {live && <p className="text-sm text-muted-foreground">תשלום לפני השליחה ייפתח בהמשך.</p>}
      {showBit && (
        <div id="preview-bit-payment" className="grid justify-items-center gap-2 rounded-[6px] border border-border bg-background p-4">
          <QrCode aria-hidden="true" className="size-24" />
          <p className="text-sm text-muted-foreground">הדגמת תשלום ב־bit</p>
        </div>
      )}
    </>
  )
}

function WalletPreview({ name, logo, width, className, displayOnly }: {
  name: string
  logo: string
  width: number
  className: string
  displayOnly: boolean
}) {
  const button = (
    <Button type="button" variant="outline" className={cn(methodButtonClass, className)} disabled={displayOnly}>
      <Image src={logo} alt={name} width={width} height={22} />
    </Button>
  )

  if (displayOnly) return button

  return (
    <Dialog.Root>
      <Dialog.Trigger render={button} />
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/35" />
        <Dialog.Popup
          dir="rtl"
          className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-[6px] border border-border bg-card p-6 text-center shadow-lg"
        >
          <Dialog.Title className="font-semibold"><bdi dir="ltr">{name}</bdi></Dialog.Title>
          <Dialog.Description className="mt-2 text-sm text-muted-foreground">הדגמת תשלום בלבד</Dialog.Description>
          <Dialog.Close render={<Button type="button" variant="outline" className="mt-4" />}>
            סגירה
          </Dialog.Close>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
