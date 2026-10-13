/**
 * PayMe's sale_return_url points here after checkout. The customer's browser
 * requests this route, then follows our Location header to the homepage.
 * This strips PayMe's query parameters without loading an intermediate UI;
 * payment confirmation happens separately through /api/webhooks/payment.
 *
 * @param request - PayMe browser return; its payment parameters are discarded.
 * @returns An uncached 303 redirect. Only the webhook confirms payment.
 */
export function GET(request: Request): Response {
  return new Response(null, {
    status: 303,
    headers: {
      Location: new URL("/", request.url).toString(),
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  })
}
