"use client"

import { useId, useRef, useState, type FormEvent } from "react"
import { Popover } from "@base-ui/react/popover"
import { CheckCircle2, Mail } from "lucide-react"
import { z } from "zod"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"

type DeliveryConfirmationPopoverProps = {
  disabled: boolean
  inActivityLog?: boolean
  onSendingChange: (sending: boolean) => void
  /** Dev previews supply a simulated sender in place of the session API. */
  onSendConfirmation?: (email: string) => Promise<void>
}

type SendState =
  | { status: "idle" }
  | { status: "sending" }
  | { status: "sent" }
  | { status: "error"; message: string }

const SEND_ERROR_MESSAGE = "לא הצלחנו לשלוח את אישור המסירה בדוא״ל. נסו שוב."
const emailSchema = z.email()

/** Collects an email and sends confirmation for the current delivered fax. */
export function DeliveryConfirmationPopover({
  disabled,
  inActivityLog = false,
  onSendingChange,
  onSendConfirmation = sendDeliveryConfirmation,
}: DeliveryConfirmationPopoverProps) {
  const emailId = useId()
  const feedbackId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [email, setEmail] = useState("")
  const [state, setState] = useState<SendState>({ status: "idle" })
  const isSending = state.status === "sending"
  const isEmailValid = emailSchema.safeParse(email.trim()).success

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSending || disabled || !isEmailValid) return

    setState({ status: "sending" })
    // Keep the session's New fax action disabled until this request finishes.
    onSendingChange(true)

    try {
      await onSendConfirmation(email.trim())
      setState({ status: "sent" })
    } catch (error) {
      setState({
        status: "error",
        message: error instanceof Error ? error.message : SEND_ERROR_MESSAGE,
      })
    } finally {
      onSendingChange(false)
    }
  }

  return (
    <Popover.Root
      onOpenChange={(open) => {
        if (open && state.status === "sent") setState({ status: "idle" })
      }}
    >
      <Popover.Trigger
        type="button"
        disabled={disabled}
        className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-medium text-success underline decoration-success/40 underline-offset-4 transition-colors hover:text-foreground focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40 disabled:cursor-default disabled:opacity-60"
      >
        <Mail aria-hidden="true" className={cn("size-3.5 shrink-0", inActivityLog && "order-last")} />
        קבלת אישור מסירה
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="top" sideOffset={8} className="z-50">
          <Popover.Popup
            dir="rtl"
            initialFocus={inputRef}
            className="w-[min(90vw,22rem)] rounded-xl border border-border bg-popover p-4 text-popover-foreground shadow-lg outline-none"
          >
            <Popover.Title className="text-sm font-semibold">
              קבלת אישור מסירה
            </Popover.Title>
            {state.status === "sent" ? (
              <p
                role="status"
                className="mt-4 flex items-start gap-1.5 text-sm text-success"
              >
                <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                אישור המסירה נשלח לכתובת הדוא״ל שהזנתם.
              </p>
            ) : (
              <>
                <Popover.Description className="mt-1 text-sm text-muted-foreground">
                  נשלח אליכם אישור מסירה עם עותק הפקס כקובץ PDF.
                </Popover.Description>
                <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor={emailId} className="text-sm font-medium">
                      כתובת דוא״ל
                    </label>
                    <Input
                      ref={inputRef}
                      id={emailId}
                      name="email"
                      type="email"
                      required
                      autoComplete="email"
                      autoCapitalize="none"
                      spellCheck={false}
                      dir="ltr"
                      placeholder="name@example.com"
                      data-clarity-mask="true"
                      disabled={isSending || disabled}
                      value={email}
                      onChange={(event) => {
                        setEmail(event.currentTarget.value)
                        setState({ status: "idle" })
                      }}
                      aria-describedby={
                        state.status === "error"
                          ? feedbackId
                          : undefined
                      }
                      className="h-10 text-base placeholder:text-muted-foreground/40 focus-visible:border-muted-foreground/60 focus-visible:ring-0 md:text-base"
                    />
                  </div>
                  <Button
                    type="submit"
                    disabled={isSending || disabled || !isEmailValid}
                    aria-busy={isSending}
                    className="h-10 w-full"
                  >
                    {isSending ? (
                      <>
                        <Spinner data-icon="inline-start" />
                        שולחים…
                      </>
                    ) : (
                      "שלחו לי אישור מסירה"
                    )}
                  </Button>
                  {state.status === "error" ? (
                    <p id={feedbackId} role="alert" className="text-sm text-destructive">
                      {state.message}
                    </p>
                  ) : null}
                </form>
              </>
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}

/** Waits for the session's confirmation Workflow to hand the email to Cloudflare. */
async function sendDeliveryConfirmation(email: string): Promise<void> {
  let response: Response

  try {
    response = await fetch("/api/session/delivery-confirmation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    })
  } catch {
    throw new Error("לא הצלחנו להשלים את הבקשה. בדקו את החיבור לאינטרנט ונסו שוב.")
  }

  if (!response.ok) {
    const result = (await response.json().catch(() => null)) as {
      message?: string
    } | null
    throw new Error(result?.message || SEND_ERROR_MESSAGE)
  }
}
