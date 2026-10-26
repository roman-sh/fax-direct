"use client"

import { useState } from "react"

import type { FaxSessionData } from "@/shared/session/fax-session.types"

export type RecipientSaveState =
  | { status: "idle" }
  | { status: "saving" }
  | { status: "ready" }
  | { status: "error"; message: string }

type ErrorResponse = {
  message?: string
}

/** Saves the recipient and returns the authoritative payment-ready session. */
export function useRecipientSave() {
  const [state, setState] =
    useState<RecipientSaveState>({ status: "idle" })

  async function save(
    recipient: string
  ): Promise<FaxSessionData | null> {
    setState({ status: "saving" })

    let response: Response

    try {
      response = await fetch("/api/session/recipient", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ recipient }),
      })
    } catch (error) {
      // Browser request errors have different wording; unrecognized errors use
      // a neutral fallback rather than assuming a connection problem.
      const isRequestError =
        error instanceof Error &&
        [
          "Load failed",
          "Failed to fetch",
          "NetworkError when attempting to fetch resource.",
        ].includes(error.message)

      setState({
        status: "error",
        message: isRequestError
          ? "לא הצלחנו להשלים את הבקשה. בדקו את החיבור לאינטרנט ונסו שוב."
          : "משהו השתבש. נסו שוב.",
      })
      return null
    }

    try {
      const result = (await response.json()) as
        | ErrorResponse
        | FaxSessionData

      if (!response.ok) {
        setState({
          status: "error",
          message:
            "message" in result && result.message
              ? result.message
              : "משהו השתבש. נסו שוב.",
        })
        return null
      }

      setState({ status: "ready" })
      return result as FaxSessionData
    } catch {
      setState({
        status: "error",
        message: "משהו השתבש. נסו שוב.",
      })
      return null
    }
  }

  function reset() {
    setState({ status: "idle" })
  }

  return {
    reset,
    save,
    state,
  }
}
