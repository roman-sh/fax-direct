import { z } from "zod"

import { acceptFaxHandoff } from "@/server/session/fax-handoff.service"

// Check the form fields here. The recipient service validates the phone number,
// and the document preparation Workflow validates the file contents.
const handoffRequestSchema = z.object({
  file: z.file(),
  recipient: z.string(),
})

/**
 * Accepts a file and recipient, replaces the browser session, and opens the form.
 * acceptFaxHandoff records the new cookie in Next.js's response cookie store.
 * Next.js includes it as a Set-Cookie header on the redirect response.
 */
export async function POST(request: Request): Promise<Response> {
  let body: z.infer<typeof handoffRequestSchema>

  // Read the file and phone number submitted by the browser's upload form.
  try {
    const formData = await request.formData()
    body = handoffRequestSchema.parse({
      file: formData.get("file"),
      recipient: formData.get("recipient"),
    })
  } catch (error) {
    console.warn("Invalid fax handoff request:", error)
    return Response.json({ message: "יש לבחור קובץ ולהזין מספר פקס." }, { status: 400 })
  }

  // Save both inputs in a new session, then replace the normal browser cookie.
  // That cookie is sent with this response, so the next page can restore the fax.
  await acceptFaxHandoff(body)

  // 303 tells the browser to open the homepage with GET after this POST.
  // It sends the new cookie on that GET; refreshing the page won't upload again.
  // request.url supplies this endpoint's server address; "/" selects its homepage.
  // For example, https://fax.direct/api/handoff redirects to https://fax.direct/.
  // Local development requests redirect to the local server's homepage.
  return Response.redirect(new URL("/", request.url), 303)
}
