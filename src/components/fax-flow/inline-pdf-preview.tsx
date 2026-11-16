"use client"

import { useEffect, useState, type ReactNode } from "react"
import type { LocalEngine } from "@embedpdf/engine"

import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"

let previewEngine: LocalEngine | undefined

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
  onReady?: (document: { file: File; pageCount: number }) => void
  fallback?: ReactNode
}) {
  const [preview, setPreview] = useState<PreviewState>({ status: "loading" })

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let cancelPageRender: (() => void) | undefined
    const pages: string[] = []

    setPreview({ status: "loading" })

    async function loadPdf() {
      try {
        const [{ localEngine }, bytes] = await Promise.all([
          import("@embedpdf/engine"),
          file ? file.arrayBuffer() : loadPreparedPdf(signal),
        ])
        if (signal.aborted) return

        // Reuse the package's browser worker while closing each PDF after rendering.
        const engine = previewEngine ??= localEngine()
        const pdf = await engine.open({ kind: "bytes", bytes })
        try {
          if (signal.aborted) return
          const { pages: pdfPages, pageCount } = await pdf.pages.list()
          if (pageCount > maxPages) {
            if (!signal.aborted) setPreview({ status: "error", message: `ניתן להציג עד ${maxPages} עמודים.` })
            return
          }

          // Render one page at a time and bound the bitmap size in both dimensions.
          for (const page of pdfPages) {
            if (signal.aborted) return
            const { width, height } = page.size
            const render = pdf.page(page.ref).render.image({
              format: "png",
              viewport: { kind: "scale", scale: 960 / Math.max(width, height) },
              maxOutputPixels: 960 * 960,
            })
            cancelPageRender = () => render.abort()
            const image = await render
            cancelPageRender = undefined
            if (signal.aborted) return
            const bitmap = await image.blob()
            if (signal.aborted) return
            pages.push(URL.createObjectURL(bitmap))
          }
          if (!signal.aborted) {
            setPreview({ status: "ready", pages })
            if (file) onReady?.({ file, pageCount })
          }
        } finally {
          cancelPageRender = undefined
          await pdf.close().catch(() => {})
        }
      } catch {
        if (!signal.aborted) setPreview({ status: "error", message: "לא הצלחנו להציג את ה-PDF." })
      }
    }

    void loadPdf()
    return () => {
      controller.abort()
      cancelPageRender?.()
      for (const page of pages) URL.revokeObjectURL(page)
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
