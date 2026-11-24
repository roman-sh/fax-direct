/**
 * Receives the callback URL supplied when we create a CloudConvert job.
 * The job's tag contains the ID of the document-preparation Workflow run.
 */
import { getCloudflareContext } from "@opennextjs/cloudflare"
import { z } from "zod"

import { DOCUMENT_CONVERSION_RESULT_EVENT } from "@/server/document/document-conversion.constants"

// The full CloudConvert payload contains job and task details. Only the event
// and our tag are needed to resume document preparation.
const callbackSchema = z.object({
  event: z.enum(["job.finished", "job.failed"]),
  job: z.object({ tag: z.string().min(1) }),
})

/** Validates the callback and forwards its event to document preparation. */
export async function POST(request: Request): Promise<Response> {
  let callback: z.infer<typeof callbackSchema>

  try {
    callback = callbackSchema.parse(await request.json())
  } catch (error) {
    console.error("Invalid CloudConvert callback:", error)
    return new Response("Invalid CloudConvert callback.", { status: 400 })
  }

  const { env } = getCloudflareContext()
  const workflowInstanceId = callback.job.tag

  try {
    // Find the specific preparation run that created this job. It is paused
    // at waitForEvent; this signal lets it continue or mark the document failed.
    const workflow = await env.DOCUMENT_PREPARATION_WORKFLOW.get(
      workflowInstanceId
    )
    // Pass CloudConvert's event name unchanged. A finished job includes the
    // export of the PDF back into R2.
    await workflow.sendEvent({
      type: DOCUMENT_CONVERSION_RESULT_EVENT,
      payload: { event: callback.event },
    })

    // Acknowledge delivery so CloudConvert does not retry this callback.
    return new Response(null, { status: 204 })
  } catch (error) {
    console.error("Could not signal document preparation:", error)
    // CloudConvert retries server errors, including transient Workflow failures.
    return new Response("Could not signal document preparation.", {
      status: 503,
    })
  }
}
