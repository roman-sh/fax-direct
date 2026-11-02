"use client"

import type { ComponentProps } from "react"
import { Tooltip } from "@base-ui/react/tooltip"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/** Shared document/phone action, including when used as a dialog trigger. */
export function SummaryAction({
  label,
  text = label,
  className,
  children,
  ...props
}: ComponentProps<typeof Button> & { label: string; text?: string }) {
  return (
    <Tooltip.Root disabled={props.disabled}>
      <Tooltip.Trigger
        delay={0}
        closeDelay={0}
        render={
          <Button
            {...props}
            type="button"
            variant="outline"
            size="sm"
            aria-label={label}
            title={undefined}
            className={cn("h-8 cursor-pointer gap-1.5 rounded-md px-2.5 text-xs shadow-xs", className)}
          >
            {children}
            <span>{text}</span>
          </Button>
        }
      />
      <Tooltip.Portal>
        <Tooltip.Positioner side="top" sideOffset={6} className="z-60">
          <Tooltip.Popup dir="rtl" className="rounded-md bg-foreground px-2.5 py-1.5 text-xs text-background shadow-md">
            {label}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}
