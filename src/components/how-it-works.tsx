import { CircleHelp } from "lucide-react"

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert"
import { SupportedFormatsPopover } from "@/components/supported-formats-popover"
import { formatFaxQuote } from "@/lib/format-fax-quote"
import type { FaxSessionQuote } from "@/shared/session/fax-session.types"

export function HowItWorks({ price }: { price: FaxSessionQuote }) {
  return (
    <section
      aria-labelledby="how-it-works-title"
      className="mx-auto w-full max-w-6xl"
    >
      <Alert
        role="note"
        className="border-border/70 bg-card/65 px-4 py-3 sm:px-5"
      >
        <CircleHelp className="text-brand" aria-hidden="true" />
        <AlertTitle id="how-it-works-title">איך זה עובד?</AlertTitle>
        <AlertDescription className="leading-relaxed">
          מעלים מסמך, מזינים מספר פקס בישראל ושולחים. עוקבים אחר מצב השליחה
          בזמן אמת, ומשלמים {formatFaxQuote(price)} רק לאחר מסירה מוצלחת,
          בתשלום חד־פעמי ומאובטח באמצעות PayMe. אם הפקס לא יימסר, לא יידרש
          תשלום. אין צורך בהרשמה או במנוי. המסמך נמחק מהמערכת לאחר 24 שעות.{" "}
          <SupportedFormatsPopover />
        </AlertDescription>
      </Alert>
    </section>
  )
}
