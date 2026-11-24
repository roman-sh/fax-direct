import "server-only"

import { uploadFaxDocument } from "@/server/document/document-upload.service"
import { saveFaxRecipient } from "@/server/recipient/recipient.service"
import { mintFaxBrowserSession } from "@/server/session/fax-browser-session.service"
import { createFaxSessionId } from "@/shared/session/fax-session-id"

/** Saves a new fax, then sets its browser cookie after the upload is accepted. */
export async function acceptFaxHandoff({
  file,
  recipient,
}: {
  file: File
  recipient: string
}): Promise<void> {
  const sessionId = createFaxSessionId()

  await saveFaxRecipient({ input: recipient, sessionId })
  await uploadFaxDocument({ file, sessionId })

  // A handoff intentionally replaces any existing browser session. An earlier
  // fax keeps running, but the browser now follows this new fax. Revisit this
  // policy before supporting unused prepaid sessions.
  await mintFaxBrowserSession(sessionId)
}
