"use client"

import { useEffect, useState } from "react"
import { InlinePdfPreview } from "@/components/fax-flow/inline-pdf-preview"
import { Spinner } from "@/components/ui/spinner"

/** Fetches the private PDF on demand and reuses the application's PDF renderer. */
export function DashboardDocumentPreview({
  sessionId,
  filename,
  pages,
}: {
  sessionId: string
  filename: string | null
  pages: number | null
}) {
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const url = `/dashboard/documents/${encodeURIComponent(sessionId)}`

  useEffect(() => {
    const controller = new AbortController()
    setFile(null)
    setError(null)
    async function load() {
      try {
        const response = await fetch(url, {
          signal: controller.signal,
          cache: "no-store",
        })
        if (
          !response.ok ||
          !response.headers.get("Content-Type")?.includes("application/pdf")
        ) {
          throw new Error(
            response.status === 404
              ? "The document is no longer available."
              : "Could not load the document. Refresh the dashboard or sign in again."
          )
        }
        const blob = await response.blob()
        if (!controller.signal.aborted)
          setFile(
            new File([blob], filename ?? "document.pdf", {
              type: "application/pdf",
            })
          )
      } catch (error) {
        if (!controller.signal.aborted)
          setError(
            error instanceof Error
              ? error.message
              : "Could not load the document."
          )
      }
    }
    void load()
    return () => controller.abort()
  }, [url, filename])

  return (
    <div className="dash-document-preview">
      <div className="dash-preview-toolbar">
        <span>Prepared PDF</span>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="underline"
        >
          Open in new tab
        </a>
      </div>
      {error ? (
        <p role="alert" className="p-4 text-sm text-red-600">
          {error}
        </p>
      ) : file ? (
        <InlinePdfPreview file={file} maxPages={pages ?? Infinity} />
      ) : (
        <p
          role="status"
          className="flex items-center gap-2 p-4 text-sm text-neutral-500"
        >
          <Spinner className="size-4" />
          Loading document…
        </p>
      )}
    </div>
  )
}
