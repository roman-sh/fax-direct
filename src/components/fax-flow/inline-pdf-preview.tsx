"use client"

import { useEffect, useState, type ReactNode } from "react"
import type { PDFDocumentLoadingTask } from "unpdf/pdfjs"

import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"

type PreviewState =
  | { status: "loading" }
  | { status: "ready"; pages: string[] }
  | { status: "error"; message: string }

export function InlinePdfPreview({
  file,
  maxPages,
  onReady,
  fallback,
}: {
  file?: File
  maxPages: number
  onReady?: (file: File) => void
  fallback?: ReactNode
}) {
  const [preview, setPreview] = useState<PreviewState>({ status: "loading" })

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let loadingTask: PDFDocumentLoadingTask | undefined
    const pages: string[] = []

    setPreview({ status: "loading" })

    function releaseDocument() {
      const task = loadingTask
      loadingTask = undefined
      void task?.destroy().catch(() => {})
    }

    async function loadPdf() {
      try {
        const [{ getDocument }, { renderPageAsImage }, bytes] = await Promise.all([
          import("unpdf/pdfjs"),
          import("unpdf"),
          file ? file.arrayBuffer() : loadPreparedPdf(signal),
        ])
        if (signal.aborted) return

        loadingTask = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true })
        const pdf = await loadingTask.promise
        if (pdf.numPages > maxPages) {
          if (!signal.aborted) setPreview({ status: "error", message: `ניתן להציג עד ${maxPages} עמודים.` })
          return
        }

        // Render one page at a time and bound the bitmap size, including for unusual paper sizes.
        for (let pageNumber = 1; pageNumber <= pdf.numPages && !signal.aborted; pageNumber++) {
          const page = await pdf.getPage(pageNumber)
          const { width, height } = page.getViewport({ scale: 1 })
          const bitmap = await renderPageAsImage(pdf, pageNumber, { scale: 960 / Math.max(width, height) })
          if (signal.aborted) return
          pages.push(URL.createObjectURL(new Blob([bitmap], { type: "image/png" })))
          page.cleanup()
        }
        if (!signal.aborted) {
          setPreview({ status: "ready", pages })
          if (file) onReady?.(file)
        }
      } catch {
        if (!signal.aborted) setPreview({ status: "error", message: "לא הצלחנו להציג את ה-PDF." })
      } finally {
        releaseDocument()
      }
    }

    void loadPdf()
    return () => {
      controller.abort()
      for (const page of pages) URL.revokeObjectURL(page)
      releaseDocument()
    }
  }, [file, maxPages, onReady])

  if (preview.status === "loading") {
    return <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Spinner className="size-4" /> מכינים תצוגה מקדימה…</p>
  }

  if (preview.status === "error") {
    return fallback ?? <p role="alert" className="text-sm text-destructive">{preview.message}</p>
  }

  const singlePage = preview.pages.length === 1
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{singlePage ? "עמוד אחד" : `${preview.pages.length} עמודים`}</p>
      <ol
        aria-label="עמודי המסמך"
        data-clarity-mask="true"
        dir="rtl"
        className={cn("grid items-start gap-3", singlePage ? "mx-auto max-w-[28rem]" : "sm:grid-cols-2")}
      >
        {preview.pages.map((page, index) => (
          <li key={page} className="relative overflow-hidden rounded-md border border-border bg-white">
            {/* The image is a locally rendered PDF page with its original proportions. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={page} alt={`עמוד ${index + 1}`} className="block h-auto w-full" />
            <span aria-hidden="true" className="absolute start-2 top-2 rounded-sm bg-black/70 px-1.5 text-xs text-white">{index + 1}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

async function loadPreparedPdf(signal: AbortSignal): Promise<ArrayBuffer> {
  const response = await fetch("/api/session/document/preview", {
    method: "POST",
    cache: "no-store",
    signal,
  })
  if (!response.ok) throw new Error("Prepared PDF is unavailable.")
  const { url } = (await response.json()) as { url?: unknown }
  if (typeof url !== "string") throw new Error("Missing prepared PDF URL.")
  const pdf = await fetch(url, { signal, cache: "no-store" })
  if (!pdf.ok) throw new Error("Could not load the prepared PDF.")
  return pdf.arrayBuffer()
}
