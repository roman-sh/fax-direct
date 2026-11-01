"use client"

import { Component, useEffect, useState, useSyncExternalStore, type ComponentProps, type ReactNode } from "react"
import { LiquidMetal } from "@paper-design/shaders-react"
import { ArrowRight } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)"

function subscribeToReducedMotion(callback: () => void) {
  const query = window.matchMedia(REDUCED_MOTION_QUERY)
  query.addEventListener("change", callback)
  return () => query.removeEventListener("change", callback)
}

const getReducedMotion = () => window.matchMedia(REDUCED_MOTION_QUERY).matches
// Keep the server/hydration frame still until the browser preference is known.
const getServerReducedMotion = () => true

let supportsWebGL2: boolean | undefined

function canRenderShader() {
  if (supportsWebGL2 !== undefined) return supportsWebGL2

  try {
    const context = document.createElement("canvas").getContext("webgl2")
    supportsWebGL2 = Boolean(context)
    context?.getExtension("WEBGL_lose_context")?.loseContext()
  } catch {
    supportsWebGL2 = false
  }

  return supportsWebGL2
}

/** Keep the action usable if the decorative component fails to render. */
class ShaderBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}

type ButtonLiquidProps = Omit<ComponentProps<typeof Button>, "variant" | "className"> & {
  className?: string
}

export default function ButtonLiquid({
  children = "Get Started",
  className,
  disabled,
  onMouseEnter,
  onMouseLeave,
  onFocus,
  onBlur,
  ...props
}: ButtonLiquidProps) {
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const [showShader, setShowShader] = useState(false)
  useEffect(() => { setShowShader(canRenderShader()) }, [])
  const reduceMotion = useSyncExternalStore(
    subscribeToReducedMotion,
    getReducedMotion,
    getServerReducedMotion,
  )
  const speed = reduceMotion || disabled ? 0 : hovered || focused ? 3 : 1.5

  return (
    <Button
      {...props}
      type={props.type ?? "button"}
      variant="ghost"
      disabled={disabled}
      onMouseEnter={(event) => { setHovered(true); onMouseEnter?.(event) }}
      onMouseLeave={(event) => { setHovered(false); onMouseLeave?.(event) }}
      onFocus={(event) => { setFocused(true); onFocus?.(event) }}
      onBlur={(event) => { setFocused(false); onBlur?.(event) }}
      className={cn(
        "group relative h-auto cursor-pointer overflow-hidden rounded-full border-0 p-1 shadow-lg hover:bg-transparent dark:hover:bg-transparent motion-safe:transition-transform motion-safe:active:scale-95",
        className,
      )}
    >
      <span className="pointer-events-none absolute -inset-6 z-0 bg-linear-to-br from-zinc-400 via-zinc-100 to-zinc-500" aria-hidden="true">
        {showShader ? <ShaderBoundary>
          <LiquidMetal
            colorBack="#8a8a8f"
            colorTint="#ffffff"
            speed={speed}
            repetition={4}
            distortion={0.15}
            softness={0.1}
            shiftRed={0.3}
            shiftBlue={-0.3}
            angle={45}
            shape="none"
            fit="cover"
            style={{ width: "100%", height: "100%" }}
          />
        </ShaderBoundary> : null}
      </span>
      <span className="relative z-10 flex items-center gap-3 rounded-full bg-background py-1.5 ps-1.5 pe-6 text-sm font-medium text-foreground group-hover:bg-muted motion-safe:transition-colors motion-safe:duration-300">
        <span className="flex size-8 items-center justify-center rounded-full bg-muted text-muted-foreground group-hover:bg-background group-hover:text-foreground motion-safe:transition-colors motion-safe:duration-300">
          <ArrowRight aria-hidden="true" className="size-4 motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:-rotate-45" />
        </span>
        {children}
      </span>
    </Button>
  )
}
