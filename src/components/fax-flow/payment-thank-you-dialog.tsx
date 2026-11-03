"use client"

import { useRef } from "react"
import { Dialog } from "@base-ui/react/dialog"
import { motion } from "motion/react"
import { X } from "lucide-react"

import { Button } from "@/components/ui/button"

/** Shared by the real paid-session observer and the standalone design preview. */
export function PaymentThankYouDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const closeRef = useRef<HTMLButtonElement>(null)
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-60 bg-black/35 backdrop-blur-sm transition-opacity duration-200 data-starting-style:opacity-0 data-ending-style:opacity-0" />
        <Dialog.Popup
          dir="rtl"
          initialFocus={closeRef}
          className="fixed top-1/2 left-1/2 z-60 flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col items-center overflow-y-auto rounded-[6px] border border-border bg-card px-6 py-9 text-center shadow-2xl outline-none transition-[opacity,scale] duration-200 data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0 sm:px-9 sm:py-10"
        >
          <Dialog.Close type="button" aria-label="סגירת הודעת התודה" className="absolute top-2 left-2 flex size-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
            <X className="size-5" aria-hidden="true" />
          </Dialog.Close>
          {open ? <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
            aria-hidden="true"
            className="mb-6 flex size-20 shrink-0 items-center justify-center rounded-full bg-success-subtle text-success ring-8 ring-success-subtle/40"
          >
            <svg viewBox="0 0 40 40" fill="none" className="size-11">
              <motion.path d="m10 20 7 7 14-15" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.15, duration: 0.4 }} />
            </svg>
          </motion.div> : null}
          <Dialog.Title className="text-xl leading-snug font-semibold sm:text-2xl">
            תודה שבחרתם בפקס דיירקט!
          </Dialog.Title>
          <Dialog.Description className="mt-3 text-base leading-7 text-muted-foreground">
            התשלום התקבל בהצלחה.
          </Dialog.Description>
          <Dialog.Close render={<Button ref={closeRef} type="button" size="lg" className="mt-7 h-11 min-w-32" />}>
            סגירה
          </Dialog.Close>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
