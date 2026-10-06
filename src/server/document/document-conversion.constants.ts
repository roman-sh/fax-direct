/** Signal sent to the preparation Workflow when a CloudConvert job ends. */
export const DOCUMENT_CONVERSION_RESULT_EVENT = "document-conversion-result"

/** Our small event payload, not CloudConvert's raw webhook response. */
export type DocumentConversionResult = {
  status: "finished" | "failed"
}
