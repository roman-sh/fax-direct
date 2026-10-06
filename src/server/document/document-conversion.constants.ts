/** Signal sent to the preparation Workflow when a CloudConvert job ends. */
export const DOCUMENT_CONVERSION_RESULT_EVENT = "document-conversion-result"

/** CloudConvert's event name, without the full job or task details. */
export type DocumentConversionResult = {
  event: "job.finished" | "job.failed"
}
