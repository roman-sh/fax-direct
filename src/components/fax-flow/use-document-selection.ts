"use client"

import { useState } from "react"

import { trackUnsupportedDocumentSelection } from "@/lib/clarity"
import {
  ACCEPTED_DOCUMENT_FORMATS,
  getDocumentExtension,
} from "@/shared/document/document-formats"

export type DocumentSelectionState =
  | { status: "empty" }
  | { status: "valid" }
  | { status: "invalid"; message: string }

/** Owns the selected file and performs inexpensive browser-side checks. */
export function useDocumentSelection({
  maxFileBytes,
}: {
  maxFileBytes: number
}) {
  const [file, setFile] = useState<File | null>(null)
  const [selection, setSelection] =
    useState<DocumentSelectionState>({ status: "empty" })

  function selectFile(nextFile: File | null) {
    setFile(nextFile)

    if (!nextFile) {
      setSelection({ status: "empty" })
      return false
    }

    const extension = getDocumentExtension(nextFile.name)
    const isAccepted = ACCEPTED_DOCUMENT_FORMATS.some(
      (format) => format === extension
    )

    if (!isAccepted) {
      setSelection({
        status: "invalid",
        message: "סוג הקובץ אינו נתמך. בדקו את רשימת הקבצים הנתמכים.",
      })
      // Both the picker and drag-and-drop use this validation. Send the filename
      // to Clarity, but never upload the rejected file's contents.
      trackUnsupportedDocumentSelection(nextFile.name)
      return false
    }

    if (nextFile.size > maxFileBytes) {
      setSelection({
        status: "invalid",
        message: `גודל הקובץ המרבי הוא ${formatMegabytes(maxFileBytes)}MB.`,
      })
      return false
    }

    if (nextFile.size === 0) {
      setSelection({
        status: "invalid",
        message: "הקובץ ריק.",
      })
      return false
    }

    setSelection({ status: "valid" })
    // Return the result synchronously: selection starts its own upload without
    // waiting for React to render the newly selected file.
    return true
  }

  return {
    file,
    selection,
    selectFile,
  }
}

function formatMegabytes(bytes: number): string {
  return Number.isInteger(bytes / 1024 / 1024)
    ? String(bytes / 1024 / 1024)
    : (bytes / 1024 / 1024).toFixed(1)
}
