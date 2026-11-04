"use client"

import { useId, type ReactNode } from "react"
import { LayoutGroup, MotionConfig, motion } from "motion/react"

import { Card } from "@/components/ui/card"
import { cn } from "@/lib/utils"

// One timing curve for the card and its panels; the guide stays below it.
export const ENTRY_LAYOUT_TRANSITION = {
  type: "tween",
  duration: 0.6,
  ease: [0.22, 1, 0.36, 1],
} as const

// Card passes its ref through to its DOM element (React 19).
export const EntryCard = motion.create(Card)

/** Isolate shared layout IDs so independent dev previews cannot animate together. */
export function EntryMotion({ children }: { children: ReactNode }) {
  const id = useId()
  return (
    <LayoutGroup id={id}>
      <MotionConfig transition={ENTRY_LAYOUT_TRANSITION}>
        {children}
      </MotionConfig>
    </LayoutGroup>
  )
}

/** The same shared element in the card and underneath it, not two fade-ins. */
export function EntryGuide({
  inline = false,
  animateLayout = true,
  children,
  ...props
}: {
  inline?: boolean
  animateLayout?: boolean
  children: ReactNode
  "data-guide-position": "inside" | "below"
}) {
  return (
    <motion.div
      {...props}
      layout={animateLayout}
      layoutId={animateLayout ? "how-it-works" : undefined}
      initial={false}
      className={cn(
        "relative z-30 min-w-0",
        inline && "md:col-start-1 md:row-start-1"
      )}
    >
      <motion.div layout={animateLayout ? "position" : false} className="h-full">
        {children}
      </motion.div>
    </motion.div>
  )
}
