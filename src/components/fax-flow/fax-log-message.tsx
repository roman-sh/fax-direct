"use client"

import { TextEffect } from "@/components/motion-primitives/text-effect"

/** Each activity row's stable key keeps old messages still; a new entry replays. */
export function FaxLogMessage({ message, dir }: {
  message: string
  dir: "rtl" | "ltr"
}) {
  return (
    <TextEffect
      as="span"
      per="char"
      dir={dir}
      className="min-w-0 flex-1 overflow-clip whitespace-pre-wrap"
      variants={{ item: {
        hidden: { opacity: 0, x: -600 },
        visible: { opacity: 1, x: 0 },
        exit: { opacity: 0 },
      } }}
      containerTransition={{ staggerChildren: 1.64 / Math.max(Array.from(message).length - 1, 1) }}
      segmentTransition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
    >
      {message}
    </TextEffect>
  )
}
