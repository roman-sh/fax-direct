"use client"

import { useState } from "react"

export type FaxSendState =
  | { status: "idle" }
  | { status: "starting" }
  | { status: "error"; message: string }

/** Starts the first delivery; HTTP acknowledgment lets the sheet show status immediately. */
export function useFaxSend() {
  const [state, setState] = useState<FaxSendState>({ status: "idle" })

  async function send(): Promise<boolean> {
    setState({ status: "starting" })

    try {
      const response = await fetch("/api/session/fax", { method: "POST" })
      if (!response.ok) throw new Error("Fax send request failed.")

      // The Workflow is scheduled. Its delivery snapshots arrive separately
      // through the session WebSocket, so there is no response body to merge.
      setState({ status: "idle" })
      return true
    } catch {
      setState({
        status: "error",
        message: "לא הצלחנו להתחיל את השליחה. נסו שוב.",
      })
      return false
    }
  }

  return { send, state }
}
