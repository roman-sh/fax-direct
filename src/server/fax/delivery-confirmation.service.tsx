import { renderToReadableStream } from "react-dom/server.edge"

import {
  DeliveryConfirmation,
  type DeliveryConfirmationOptions,
} from "@/server/fax/delivery-confirmation"
import type { InterfaxFax } from "@/server/fax/interfax.schema"

/**
 * Renders a delivered InterFAX transaction as print or email HTML.
 *
 * @param fax - Successful transaction returned by InterFAX.
 * @returns A complete HTML document; defaults to the print layout with an embedded logo.
 * @throws If the transaction is not delivered or its destination/time cannot be formatted.
 */
export async function renderDeliveryConfirmationHtml(
  fax: InterfaxFax,
  options: DeliveryConfirmationOptions = {}
): Promise<string> {
  if (fax.status !== 0) {
    throw new Error("Delivery confirmation requires a successfully delivered fax.")
  }

  const stream = await renderToReadableStream(
    <DeliveryConfirmation fax={fax} {...options} />
  )

  // Finish server rendering before returning one standalone HTML document.
  await stream.allReady
  return new Response(stream).text()
}

/** Converts standalone confirmation HTML to an A4 PDF through Cloudflare Browser Run. */
export async function renderDeliveryConfirmationPdf(
  html: string,
  browser: BrowserRun
): Promise<ReadableStream<Uint8Array>> {
  const pdf = await browser.quickAction("pdf", {
    html,
    cacheTTL: 0,
    gotoOptions: { waitUntil: "networkidle0" },
    pdfOptions: {
      format: "a4",
      preferCSSPageSize: true,
      printBackground: true,
    },
  })

  if (!pdf.ok || !pdf.body) {
    throw new Error(`HTML-to-PDF conversion failed: HTTP ${pdf.status}.`)
  }

  return pdf.body
}
