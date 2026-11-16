"use client"

import { useState } from "react"

import type { FaxSessionData } from "@/shared/session/fax-session.types"

export type DocumentUploadState =
  | { status: "idle" }
  | { status: "uploading"; fraction: number }
  | { status: "error"; message: string }

type ErrorResponse = {
  message?: string
}

const uploadErrorMessage = "לא הצלחנו להעלות את המסמך. נסו שוב."

/** Tracks the HTTP upload itself; document processing lives in the session. */
export function useDocumentUpload() {
  const [state, setState] =
    useState<DocumentUploadState>({ status: "idle" })

  async function upload(file: File): Promise<FaxSessionData | null> {
    setState({ status: "uploading", fraction: 0 })

    try {
      const formData = new FormData()
      formData.set("file", file)

      const session = await new Promise<FaxSessionData>((resolve, reject) => {
        const request = new XMLHttpRequest()
        request.upload.onprogress = (event) => {
          if (event.lengthComputable && event.total > 0) {
            setState({ status: "uploading", fraction: event.loaded / event.total })
          }
        }
        // The body can finish before the server stores the file and replies.
        request.upload.onload = () => setState({ status: "uploading", fraction: 1 })

        request.open("POST", "/api/session/document")
        request.responseType = "json"
        request.onloadend = () => {
          const result = request.response as ErrorResponse | FaxSessionData | null
          if (request.status >= 200 && request.status < 300 && result) {
            resolve(result as FaxSessionData)
          } else {
            const message = result && typeof result === "object" && "message" in result
              ? result.message
              : undefined
            reject(new Error(message || uploadErrorMessage))
          }
        }
        request.send(formData)
      })
      setState({ status: "idle" })
      return session
    } catch (error) {
      setState({
        status: "error",
        message: error instanceof Error ? error.message : uploadErrorMessage,
      })
      return null
    }
  }

  function reset() {
    setState({ status: "idle" })
  }

  return {
    reset,
    state,
    upload,
  }
}
