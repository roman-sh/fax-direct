"use client"

import { useState } from "react"
import { CheckCircle2 } from "lucide-react"

import { PreviewPage } from "@/app/dev/_preview"
import { PaymentThankYouDialog } from "@/components/fax-flow/payment-thank-you-dialog"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"

/** Design playground only: never reads/writes the real payment acknowledgment. */
export default function PaymentThankYouPreview() {
  const [open, setOpen] = useState(true)
  return (
    <PreviewPage title="Payment thank-you modal" intro="The same modal used after a confirmed payment. Open it as often as needed; this preview makes no requests and never changes real payment flags.">
      <Card className="items-center gap-5 px-6 py-12 text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-success/25 bg-success-subtle px-3 py-1 text-sm font-medium text-success">
          <CheckCircle2 className="size-4" aria-hidden="true" />שולם
        </span>
        <p className="text-sm text-muted-foreground">Close with the button, ×, Escape, or backdrop. Reopen to replay the checkmark animation.</p>
        <Button type="button" size="lg" onClick={() => setOpen(true)}>הצגת הודעת התודה</Button>
      </Card>
      <PaymentThankYouDialog open={open} onOpenChange={setOpen} />
    </PreviewPage>
  )
}
