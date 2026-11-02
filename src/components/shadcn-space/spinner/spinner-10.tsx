"use client"

import { memo, useEffect, useId, useMemo, useState } from "react"
import { AnimatePresence, motion, type HTMLMotionProps } from "motion/react"

import { cn } from "@/lib/utils"

type TextMorphProps = {
  words: string[]
  interval?: number
  className?: string
}

export function TextMorph({ words, interval = 2000, className }: TextMorphProps) {
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (!words.length) return
    const timer = setInterval(() => {
      setIndex((previous) => (previous + 1) % words.length)
    }, interval)
    return () => clearInterval(timer)
  }, [words, interval])

  const chars = useMemo(() => Array.from(words[index] ?? ""), [index, words])
  if (!words.length) return null

  return (
    <AnimatePresence mode="popLayout">
      <motion.span
        key={index}
        className={cn("flex gap-0.25 overflow-hidden", className)}
        initial={{ opacity: 0, y: 5 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -5 }}
        transition={{ duration: 0.4 }}
      >
        {chars.map((char, characterIndex) => (
          <motion.span
            key={characterIndex}
            className="inline-block"
            initial={{ opacity: 0, y: 5, filter: "blur(5px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -5, filter: "blur(5px)" }}
            transition={{ delay: characterIndex * 0.03, duration: 0.3 }}
          >
            {char === " " ? "\u00a0" : char}
          </motion.span>
        ))}
      </motion.span>
    </AnimatePresence>
  )
}

interface LiquidWaveSpinnerProps extends HTMLMotionProps<"div"> {
  size?: "sm" | "md" | "lg"
  hideText?: boolean
}

const sizeConfig = {
  sm: { gap: "gap-3", diameter: 80, fontSize: "text-xs" },
  md: { gap: "gap-6", diameter: 120, fontSize: "text-sm" },
  lg: { gap: "gap-8", diameter: 180, fontSize: "text-base" },
} as const

const WAVE_PATH =
  "M 0 36.5 " +
  "C 67.43 36.5, 99.09 15.5, 160.53 15.5 C 221.98 15.5, 250.54 36.5, 300 36.5 " +
  "C 348.56 36.5, 397.30 7, 457.63 7 C 517.96 7, 539.66 36.5, 600 36.5 " +
  "C 667.43 36.5, 699.09 15.5, 760.53 15.5 C 821.98 15.5, 850.54 36.5, 900 36.5 " +
  "C 948.56 36.5, 997.30 7, 1057.63 7 C 1117.96 7, 1139.66 36.5, 1200 36.5 " +
  "L 1200 800 L 0 800 Z"

const LOADING_WORDS = ["Loading assets ...", "Preparing animation ...", "Loading up preview ..."]

/** Shadcn Space's wave loader. Decorative motion, not measured upload progress. */
export const LiquidWaveSpinner = memo(function LiquidWaveSpinner({
  size = "md",
  hideText = false,
  className,
  ...props
}: LiquidWaveSpinnerProps) {
  const config = sizeConfig[size]
  const clipId = useId()

  return (
    <motion.div
      aria-hidden={hideText || undefined}
      className={cn("flex w-full flex-col items-center justify-center overflow-hidden rounded-b-lg bg-background text-primary", config.gap, className)}
      {...props}
    >
      <svg
        // Fit the whole circle; the supplied demo viewBox crops its bottom.
        viewBox="140 140 220 220"
        width={config.diameter}
        height={config.diameter}
        className="shrink-0"
        aria-hidden="true"
      >
        <defs>
          <clipPath id={clipId}>
            <circle cx="249.5" cy="249.5" r="107.5" />
          </clipPath>
        </defs>
        <circle cx="249.5" cy="249.5" r="107.5" className="fill-muted" />
        <g clipPath={`url(#${clipId})`}>
          <motion.g
            initial={{ y: 330.6 }}
            animate={{ y: 170.1 }}
            // Fixed timings avoid server/client randomness during hydration.
            transition={{ duration: 6.2, ease: "easeOut" }}
          >
            <motion.g initial={{ x: -600 }} animate={{ x: 0 }} transition={{ duration: 4, repeat: Infinity, ease: "linear" }}>
              <path d={WAVE_PATH} className="fill-current" opacity={0.4} />
            </motion.g>
          </motion.g>
          <motion.g initial={{ y: 330.6 }} animate={{ y: 180.1 }} transition={{ duration: 6.2, ease: "easeOut" }}>
            <motion.g initial={{ x: 0 }} animate={{ x: -600 }} transition={{ duration: 3, repeat: Infinity, ease: "linear" }}>
              <path d={WAVE_PATH} className="fill-current" />
            </motion.g>
          </motion.g>
        </g>
      </svg>
      {!hideText ? (
        <div className="flex items-center gap-1 text-muted-foreground select-none">
          <TextMorph words={LOADING_WORDS} interval={2000} className={cn("font-medium", config.fontSize)} />
        </div>
      ) : null}
    </motion.div>
  )
})

export default LiquidWaveSpinner
