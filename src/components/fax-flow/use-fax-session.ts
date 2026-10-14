"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import ReconnectingWebSocket from "partysocket/ws"

import type { FaxSessionEvent } from "@/shared/session/fax-session-event"
import type { FaxSessionData } from "@/shared/session/fax-session.types"

export type FaxSessionLoadState =
  | { status: "loading" }
  | { status: "ready"; session: FaxSessionData }
  | { status: "error"; message: string }

type ErrorResponse = {
  message?: string
}

/** Restores the server-owned fax session associated with the signed cookie. */
export function useFaxSession() {
  const [state, setState] =
    useState<FaxSessionLoadState>({ status: "loading" })
  // Counts snapshots that arrived over the socket, and nothing else. Local
  // mutations produce a session too, but they prove only that this tab can
  // reach the server, which is not what a liveness signal is for.
  const [beat, setBeat] = useState(0)
  const webSocketRef = useRef<ReconnectingWebSocket | null>(null)
  const [documentGeneration, setDocumentGeneration] = useState(0)
  const shouldConnect =
    state.status === "ready" && state.session.document !== null

  const load = useCallback(async (signal?: AbortSignal) => {
    setState({ status: "loading" })

    try {
      const response = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: sessionRequestBody(),
        signal,
      })
      const result = (await response.json()) as
        | ErrorResponse
        | FaxSessionData

      if (!response.ok) {
        throw new Error(
          "message" in result && result.message
            ? result.message
            : "לא הצלחנו לשחזר את השליחה. נסו שוב."
        )
      }

      setState({
        status: "ready",
        session: result as FaxSessionData,
      })
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return
      }

      setState({
        status: "error",
        message:
          error instanceof Error
            ? error.message
            : "לא הצלחנו לשחזר את השליחה. נסו שוב.",
      })
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal)

    return () => controller.abort()
  }, [load])

  useEffect(() => {
    if (!shouldConnect) {
      return
    }

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:"
    const webSocket = new ReconnectingWebSocket(
      `${protocol}//${window.location.host}/api/session/events`
    )
    webSocketRef.current = webSocket

    webSocket.addEventListener("message", (event) => {
      if (webSocketRef.current !== webSocket) {
        return
      }

      try {
        const message = JSON.parse(String(event.data)) as FaxSessionEvent

        if (message.type === "session") {
          setState({ status: "ready", session: message.session })
          setBeat((count) => count + 1)
        }
      } catch {
        // Ignore malformed messages and keep the last authoritative snapshot.
      }
    })

    return () => {
      if (webSocketRef.current === webSocket) {
        webSocketRef.current = null
      }
      webSocket.close(1000, "Session view closed")
    }
  }, [shouldConnect, documentGeneration])

  const update = useCallback((session: FaxSessionData) => {
    setState({ status: "ready", session })
  }, [])

  /**
   * Replaces the browser snapshot after the server accepts a document upload.
   *
   * @param session - Accepted upload's session returned by the upload endpoint.
   * @returns Nothing. Publishes that snapshot and reconnects the status stream
   * to receive the current document, including validation that already finished.
   */
  const acceptDocumentUpload = useCallback((session: FaxSessionData) => {
    // Retire the old listener immediately, before React commits the new state.
    // Queued events from that connection must not restore the previous document.
    const previousSocket = webSocketRef.current
    webSocketRef.current = null
    previousSocket?.close(1000, "Document replaced")

    setState({ status: "ready", session })
    setDocumentGeneration((generation) => generation + 1)
  }, [])

  /**
   * Abandons the current session for an empty one.
   *
   * The socket needs no attention. It is open only while a document exists, so
   * an empty session closes it through the effect below, and the next upload
   * opens a new one against the cookie this call has already replaced.
   */
  const startNew = useCallback(async (): Promise<boolean> => {
    try {
      const response = await fetch("/api/session/new", { method: "POST" })
      const result = (await response.json()) as
        | ErrorResponse
        | FaxSessionData

      if (!response.ok) {
        throw new Error(
          "message" in result && result.message
            ? result.message
            : "לא הצלחנו להתחיל שליחה חדשה. נסו שוב."
        )
      }

      setState({ status: "ready", session: result as FaxSessionData })
      return true
    } catch (error) {
      setState({
        status: "error",
        message:
          error instanceof Error
            ? error.message
            : "לא הצלחנו להתחיל שליחה חדשה. נסו שוב.",
      })
      return false
    }
  }, [])

  return {
    acceptDocumentUpload,
    beat,
    load,
    startNew,
    state,
    update,
  }
}

/** Builds the create/restore session request body using gclid from the current URL. */
function sessionRequestBody(): string {
  const gclid = new URLSearchParams(window.location.search).get("gclid")

  return JSON.stringify({ gclid })
}
