"use client"

import dynamic from "next/dynamic"

// EmbedPDF has a native Node runtime. Keep it out of the server-rendered bundle.
export const InlinePdfPreview = dynamic(() => import("./inline-pdf-preview-renderer"), {
  ssr: false,
})

export const PdfPreviewWarmup = dynamic(
  () => import("./inline-pdf-preview-renderer").then((module) => module.PdfPreviewWarmup),
  { ssr: false }
)
