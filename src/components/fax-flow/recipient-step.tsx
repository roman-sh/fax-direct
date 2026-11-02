"use client"

import { useEffect, useId, useRef, useState, type ReactNode } from "react"
import { ArrowLeft, ArrowRight, Phone } from "lucide-react"

import { CardHeading } from "@/components/fax-flow/flow-card"
import type { RecipientSaveState } from "@/components/fax-flow/use-recipient-save"
import { Button } from "@/components/ui/button"
import { CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import {
  validateIsraeliFaxNumber,
  type IsraeliFaxNumberValidationResult,
} from "@/shared/phone/validate-israeli-fax-number"

type RecipientStepProps = {
  isActive: boolean
  recipient: string
  save: RecipientSaveState
  documentSummary?: ReactNode
  onRecipientChange: (recipient: string) => void
  onBack: () => void
  onContinue: () => void
}

export function RecipientStep({
  documentSummary,
  ...props
}: RecipientStepProps) {
  return (
    <>
      <CardHeading
        title="מספר הפקס של הנמען"
        description="הזינו מספר בישראל, כולל קידומת."
      />
      <CardContent className="flex min-h-0 flex-1 flex-col gap-4 p-7">
        {documentSummary}
        <RecipientForm {...props} />
      </CardContent>
    </>
  )
}

/** The same validated input, usable inside the combined document card. */
export function RecipientForm({
  isActive,
  recipient,
  save,
  onRecipientChange,
  onBack,
  onContinue,
  compact = false,
}: Omit<RecipientStepProps, "documentSummary" | "onBack"> & {
  onBack?: () => void
  compact?: boolean
}) {
  const inputId = useId()
  const helpId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [touched, setTouched] = useState(false)
  const validation = validateIsraeliFaxNumber(recipient)
  const validationError =
    touched && !validation.ok
      ? getRecipientErrorMessage(validation.code)
      : null
  const error =
    save.status === "error" ? save.message : validationError
  const isSaving = save.status === "saving"

  useEffect(() => {
    if (isActive && !isSaving) {
      inputRef.current?.focus({ preventScroll: true })
    }
  }, [isActive, isSaving])

  return (
    <form
      className="flex min-h-0 flex-1 flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        setTouched(true)
        if (validation.ok && !isSaving) onContinue()
      }}
    >
        <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-3">
          {compact ? <label htmlFor={inputId} className="text-base font-semibold">מספר הפקס של הנמען</label> : null}
          <div
            className={cn(
              "flex h-14 items-center gap-3 rounded-xl border border-input bg-card px-4 transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/40",
              compact && "h-12",
              error &&
                "border-destructive/60 focus-within:border-destructive focus-within:ring-destructive/20"
            )}
          >
            <Phone
              className="size-5 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              ref={inputRef}
              id={inputId}
              name="recipient"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              disabled={isSaving}
              dir="ltr"
              placeholder="03-1234567"
              aria-label="מספר הפקס של הנמען"
              aria-describedby={helpId}
              aria-invalid={error ? true : undefined}
              value={recipient}
              onChange={(event) => {
                onRecipientChange(event.currentTarget.value)
              }}
              onBlur={() => setTouched(true)}
              className="h-full border-0 bg-transparent px-0 text-end font-mono text-lg tracking-wide placeholder:text-muted-foreground/40 focus-visible:border-0 focus-visible:ring-0 dark:bg-transparent"
            />
          </div>
          <p
            id={helpId}
            aria-live="polite"
            className={cn(
              "text-xs leading-relaxed text-muted-foreground",
              error && "text-destructive"
            )}
          >
            {error ?? (compact ? "מספר בישראל, כולל קידומת." : "אפשר להזין גם מספר ישראלי בפורמט בינלאומי.")}
          </p>
        </div>

        <div className={cn("flex items-center gap-3", onBack ? "justify-between" : "justify-end")}>
          {onBack ? <Button
            type="button"
            variant="ghost"
            size="lg"
            disabled={isSaving}
            onClick={onBack}
          >
            <ArrowRight data-icon="inline-start" />
            חזרה
          </Button> : null}
          <Button
            type="submit"
            size="lg"
            disabled={!validation.ok || isSaving}
            aria-busy={isSaving}
            className="min-w-32"
          >
            {isSaving ? (
              "שומרים…"
            ) : (
              <>
                המשך
                <ArrowLeft data-icon="inline-end" />
              </>
            )}
          </Button>
        </div>
    </form>
  )
}

function getRecipientErrorMessage(
  code: Exclude<IsraeliFaxNumberValidationResult, { ok: true }>["code"]
): string {
  switch (code) {
    case "EMPTY":
      return "יש להזין מספר פקס."
    case "INVALID_NUMBER":
      return "מספר הפקס אינו תקין. בדקו את המספר ונסו שוב."
    case "UNSUPPORTED_COUNTRY":
      return "בשלב זה ניתן לשלוח פקס רק למספר ישראלי."
  }
}
