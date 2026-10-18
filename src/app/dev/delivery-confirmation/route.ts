import { renderDeliveryConfirmationHtml } from "@/server/fax/delivery-confirmation.service"
import type { InterfaxFax } from "@/server/fax/interfax.schema"

// Fixed example supplied for design review; no provider request or session access.
const SAMPLE_FAX: InterfaxFax = {
  submitTime: "2026-10-13T02:01:02",
  contact: null,
  destinationFax: "00972774448706",
  replyEmail: "",
  subject: "YD68-QFD4-7SAK",
  pagesSubmitted: 1,
  senderCSID: "InterFAX",
  pageSize: "A4",
  pageOrientation: "Portrait",
  rendering: "Fine",
  pageHeader: null,
  userId: "roman12",
  pagesSent: 1,
  completionTime: "2026-10-13T02:02:37",
  remoteCSID: "www.myfax.co.il",
  duration: 87,
  priority: 2,
  units: 1.5,
  costPerUnit: 0.3,
  id: 1748729802,
  uri: "https://rest.interfax.net/outbound/faxes/1748729802",
  status: 0,
}

/** Shows exactly the renderer's standalone HTML, without the application layout. */
export async function GET(request: Request): Promise<Response> {
  const logoUrl = new URL("/fax-direct-logo.png", request.url).toString()

  const html = await renderDeliveryConfirmationHtml(SAMPLE_FAX, logoUrl)

  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  })
}
