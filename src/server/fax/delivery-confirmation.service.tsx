import { renderToReadableStream } from "react-dom/server.edge"

import { DeliveryConfirmation } from "@/server/fax/delivery-confirmation"
import type { InterfaxFax } from "@/server/fax/interfax.schema"

/**
 * Renders a delivered InterFAX transaction as standalone, print-ready Hebrew HTML.
 *
 * @param fax - Successful transaction returned by InterFAX.
 * @param logoUrl - Absolute project logo URL, usable by the PDF converter.
 * @returns A complete HTML document with inline CSS and a reference to the logo.
 * @throws If the transaction is not delivered or its destination/time cannot be formatted.
 */
export async function renderDeliveryConfirmationHtml(
  fax: InterfaxFax,
  logoUrl: string
): Promise<string> {
  if (fax.status !== 0) {
    throw new Error("Delivery confirmation requires a successfully delivered fax.")
  }

  const stream = await renderToReadableStream(
    <DeliveryConfirmation fax={fax} logoUrl={logoUrl} />
  )

  // Finish server rendering before returning one standalone HTML document.
  await stream.allReady
  return new Response(stream).text()
}
