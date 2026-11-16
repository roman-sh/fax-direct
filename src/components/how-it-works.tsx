"use client"

import { useId } from "react"
import { CircleHelp } from "lucide-react"

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert"
import { SupportedFormatsPopover } from "@/components/supported-formats-popover"
import { formatFaxQuote } from "@/lib/format-fax-quote"
import { cn } from "@/lib/utils"
import type { FaxSessionQuote } from "@/shared/session/fax-session.types"

export function HowItWorks({
  price,
  inline = false,
  anchorId,
}: {
  price: FaxSessionQuote
  inline?: boolean
  anchorId?: string
}) {
  const headingId = useId()
  return (
    <section
      id={anchorId}
      aria-labelledby={headingId}
      className={cn("mx-auto w-full max-w-6xl scroll-mt-8", inline && "flex h-full")}
    >
      <Alert
        role="note"
        className={cn(
          "border-border/70 bg-card/65 px-4 py-3 sm:px-5",
          inline && "content-center rounded-xl border-0 bg-muted/30 p-5 sm:p-6"
        )}
      >
        <CircleHelp className="text-brand" aria-hidden="true" />
        <AlertTitle id={headingId}>איך זה עובד?</AlertTitle>
        <AlertDescription className="leading-relaxed">
          מעלים מסמך, מזינים מספר פקס בישראל ושולחים. עוקבים אחר מצב השליחה
          בזמן אמת, ומשלמים{" "}
          <strong className="font-semibold text-foreground">
            <bdi dir="ltr">{formatFaxQuote(price)}</bdi>
          </strong>{" "}
          רק לאחר אישור המסירה,
          בתשלום חד־פעמי ומאובטח באמצעות PayMe. אין צורך בהרשמה או במנוי.
          המסמך נמחק מהמערכת לאחר 24 שעות.{" "}
          <SupportedFormatsPopover />
        </AlertDescription>
      </Alert>
    </section>
  )
}
