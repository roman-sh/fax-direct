"use client"

import { useEffect, useRef, useState } from "react"

import type { FaxSessionFax } from "@/shared/session/fax-session.types"

export type FaxRetryState =
  | { status: "idle" }
  | { status: "starting" }
  | { status: "error"; message: string }

/** Disables retry locally until a fresh delivery snapshot or a request error. */
export function useFaxRetry(fax: FaxSessionFax | null) {
  const [state, setState] =
    useState<FaxRetryState>({ status: "idle" })
  const faxAtStart = useRef(fax)

  useEffect(() => {
    if (state.status === "starting" && fax !== faxAtStart.current) {
      // Submission can fail before `queued`. A fresh `failed` snapshot also
      // ends loading, but the snapshot present at click time must not do so.
      setState({ status: "idle" })
    }
  }, [fax, state.status])

  async function retry(): Promise<boolean> {
    faxAtStart.current = fax
    setState({ status: "starting" })

    try {
      const response = await fetch("/api/session/fax/retry", {
        method: "POST",
      })
      // Next.js may return an empty or non-JSON error response. Check success
      // without parsing; all failures use the same friendly message below.
      if (!response.ok) {
        throw new Error("Fax retry request failed.")
      }

      // HTTP success acknowledges scheduling, not submission. Keep loading until
      // the DO publishes delivery progress or failure. Loading is local to this
      // mounted view and is not persisted across page refreshes.
      return true
    } catch {
      setState({
        status: "error",
        message: "לא הצלחנו להתחיל שליחה חוזרת. נסו שוב.",
      })
      return false
    }
  }

  return {
    retry,
    state,
  }
}
