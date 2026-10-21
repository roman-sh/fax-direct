import { extname } from "pathe"

/** Accepted upload extensions; all non-PDF files are converted to PDF. */
export const ACCEPTED_DOCUMENT_FORMATS = [
  "pdf",
  "jpg",
  "jpeg",
  "png",
  "docx",
  "xlsx",
] as const

/** Returns the lowercase extension without its leading dot. */
export function getDocumentExtension(fileName: string): string {
  return extname(fileName).slice(1).toLowerCase()
}
