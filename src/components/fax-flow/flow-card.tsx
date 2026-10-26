import type { CSSProperties, ReactNode } from "react"
import { Check } from "lucide-react"

import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { cn } from "@/lib/utils"

export type FaxStep = 1 | 2 | 3

type FlowCardProps = {
  step: FaxStep
  activeStep: FaxStep
  title: string
  summary: string
  icon: ReactNode
  children: ReactNode
  onOpen: (step: FaxStep) => void
  /** Prevents reopening a completed step, e.g. while a paid fax is sending. */
  locked?: boolean
  /** Lets active content determine height while retaining the stack's minimum. */
  growWithContent?: boolean
}

/**
 * The box the three cards live in. Exported because the real sheet and the dev
 * previews both need it, and the two axes below only agree if they agree
 * exactly.
 *
 * The stack turns horizontal at 499px to leave usable room for the open card
 * beside its collapsed strips. Below that, the strips run across the top and
 * bottom; the taller stack preserves the body's space between them.
 * Header actions wrap independently in CardHeading according to their content
 * and available width, regardless of which way the card stack is arranged.
 * An active card marked `data-grow` uses these heights as minimums so checkout
 * can grow without an internal scrollbar in either layout.
 */
export const FLOW_STACK_CLASS =
  "flex h-[var(--flow-stack-height)] w-full flex-col items-stretch [--flow-stack-height:37.5rem] min-[499px]:flex-row min-[499px]:items-start min-[499px]:[--flow-stack-height:31rem] lg:[--flow-stack-height:27rem] has-[>[data-grow=true]]:h-auto has-[>[data-grow=true]]:min-h-[var(--flow-stack-height)]"

/**
 * Presents one stage of the fax flow. The active card expands while completed
 * and future cards collapse into ordered tabs. Only completed tabs are
 * interactive, preventing users from skipping required validation.
 *
 * `flexBasis` and `flexGrow` size the card along whichever axis the stack is
 * running, so the same two numbers collapse it to a column of strips on a phone
 * and to a row of them on a desktop, with no second set of measurements.
 */
export function FlowCard({
  step,
  activeStep,
  title,
  summary,
  icon,
  children,
  onOpen,
  locked = false,
  growWithContent = false,
}: FlowCardProps) {
  const isActive = step === activeStep
  const isGrowing = isActive && growWithContent
  const isComplete = step < activeStep
  const state = isActive ? "active" : isComplete ? "complete" : "future"
  const cardStyle = {
    flexBasis: isGrowing
      ? "auto"
      : isActive
        ? "0rem"
        : "var(--flow-card-collapsed)",
    flexGrow: isActive ? 1 : 0,
    // Keep the closest card above more distant cards as the stack changes.
    zIndex: 30 - Math.abs(step - activeStep),
  } satisfies CSSProperties

  return (
    <Card
      data-state={state}
      data-grow={isGrowing ? "true" : undefined}
      style={cardStyle}
      className={cn(
        "relative min-h-0 min-w-0 gap-0 overflow-hidden py-0 transition-[flex-basis,flex-grow,transform,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
        // A collapsed card is a strip holding a marker, a rule, a label and an
        // icon. Standing up it is 3.25rem wide and the label turns on its side;
        // lying down it is 3.25rem tall and the label reads normally. Wider
        // screens can spare more, but only in the horizontal layout, where the
        // measurement is width taken from the open card rather than height.
        "[--flow-card-collapsed:3.25rem] md:[--flow-card-collapsed:5rem]",
        "flex ring-1 ring-foreground/12 min-[499px]:self-stretch",
        isGrowing &&
          "shrink-0 min-h-[calc(var(--flow-stack-height)-2*var(--flow-card-collapsed)+1.5rem)] min-[499px]:shrink min-[499px]:min-h-[var(--flow-stack-height)]",
        // Each card is tucked under the one before it by the same amount on
        // either axis, so the strips read as a stack rather than as a list.
        // The depth offsets do not carry over: across a row they are the stack
        // seen edge-on, but down a column they would only be uneven gaps.
        step > 1 && "-mt-3 min-[499px]:mt-0 min-[499px]:-mr-3",
        isActive &&
          "flex-1 shadow-[0_1px_2px_oklch(0.198_0.01_65/0.08),0_28px_64px_-30px_oklch(0.198_0.01_65/0.35)]",
        isComplete &&
          "bg-card shadow-[0_12px_32px_-24px_oklch(0.198_0.01_65/0.35)] min-[499px]:translate-y-2",
        state === "future" &&
          "bg-[color-mix(in_oklch,var(--card),var(--muted)_35%)] shadow-[0_10px_26px_-24px_oklch(0.198_0.01_65/0.3)] min-[499px]:translate-y-4"
      )}
    >
      <div
        className={cn(
          "flex flex-col transition-opacity duration-150",
          isGrowing ? "relative flex-1" : "absolute inset-0",
          isActive
            ? "pointer-events-auto opacity-100 delay-150"
            : "pointer-events-none opacity-0"
        )}
        aria-hidden={!isActive}
      >
        {children}
      </div>

      <button
        type="button"
        disabled={!isComplete || locked}
        onClick={() => onOpen(step)}
        className={cn(
          "absolute inset-0 flex flex-row items-center gap-3 overflow-hidden px-5 py-0 transition-opacity duration-150 min-[499px]:w-full min-[499px]:flex-col min-[499px]:gap-2 min-[499px]:px-1.5 min-[499px]:py-4 md:gap-3 md:px-2 md:py-5",
          isActive
            ? "pointer-events-none opacity-0"
            : "pointer-events-auto opacity-100 delay-150",
          isComplete && !locked
            ? "text-foreground hover:bg-brand-subtle/45"
            : "cursor-default",
          isComplete ? "text-foreground" : "text-muted-foreground"
        )}
        aria-label={
          isComplete && !locked ? `חזרה לשלב ${step}: ${title}` : title
        }
      >
        <span
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-full border text-xs font-semibold transition-colors",
            isComplete
              ? "border-success/30 bg-success-subtle text-success"
              : "border-border bg-muted text-muted-foreground"
          )}
        >
          {isComplete ? <Check className="size-4" /> : step}
        </span>

        <span
          aria-hidden="true"
          className="h-8 w-px shrink-0 bg-border"
        />

        {/* Stretching matters only lying down, where the label is the strip's
            width but nothing gives it the strip's height: an absolute child
            leaves its parent no content to be as tall as, and the parent
            collapses to nothing and clips the label away. */}
        <span className="relative min-h-0 min-w-0 flex-1 self-stretch overflow-hidden min-[499px]:w-full">
          {/* Rotating the label leaves its layout box unrotated, so the box has
              to be sized by the parent and the text centred inside it. That
              holds lying down too, where the only change is that the text is
              not turned and its length is capped by the strip rather than by
              the card's height. */}
          <span
            dir={isComplete ? "ltr" : "rtl"}
            className={cn(
              "absolute top-1/2 left-1/2 block max-w-full -translate-x-1/2 -translate-y-1/2 truncate whitespace-nowrap min-[499px]:max-w-72 min-[499px]:-rotate-90",
              isComplete
                ? "font-mono text-xs font-medium"
                : "text-xs font-semibold"
            )}
          >
            {isComplete ? summary : title}
          </span>
        </span>

        <span className="shrink-0 text-muted-foreground">{icon}</span>
      </button>
    </Card>
  )
}

export function CardHeading({
  title,
  description,
  descriptionTone = "muted",
  actions,
}: {
  title: string
  description: string
  /** `destructive` carries a failure message in place of the usual blurb. */
  descriptionTone?: "muted" | "destructive"
  /**
   * Trailing-edge controls. Status cards retain a fixed-height body, so their
   * terminal-state actions live here rather than competing for space below it.
   */
  actions?: ReactNode
}) {
  return (
    <CardHeader className="flex flex-row flex-wrap items-start gap-x-4 gap-y-3 border-b border-border px-7 py-5">
      {/* The unbroken title supplies the text group's minimum width; the
          description can wrap. Actions keep their natural width, so CSS moves
          them below both text lines when the two groups no longer fit. */}
      <div className="flex-[1_1_min-content]">
        <CardTitle className="text-lg font-semibold whitespace-nowrap">{title}</CardTitle>
        <CardDescription
          className={cn(
            "mt-1",
            descriptionTone === "destructive" && "text-destructive"
          )}
        >
          {description}
        </CardDescription>
      </div>

      {actions ? (
        <div className="max-w-full flex-none">
          {actions}
        </div>
      ) : null}
    </CardHeader>
  )
}
