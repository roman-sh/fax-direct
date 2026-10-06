import { extname } from "pathe"

export const ACCEPTED_DOCUMENT_FORMATS = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  // DOCX is converted to PDF before InterFAX submission, so it has no
  // original-format content type at the fax boundary.
  docx: null,
} as const

/** Returns the lowercase extension without its leading dot. */
export function getDocumentExtension(fileName: string): string {
  return extname(fileName).slice(1).toLowerCase()
}
