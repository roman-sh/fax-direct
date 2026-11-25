import { getCloudflareContext } from "@opennextjs/cloudflare"

/** Streams the current session PDF inside the Cloudflare Access-protected path. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ sessionId: string }> }
): Promise<Response> {
  const { sessionId } = await params
  const { env } = getCloudflareContext()
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow",
  }

  try {
    const { document } =
      await env.FAX_SESSIONS.getByName(sessionId).getSession()
    if (document?.status !== "ready" || document.format !== "pdf") {
      return new Response("A prepared PDF is not available for this session.", {
        status: 404,
        headers,
      })
    }

    const stored = await env.FAX_DOCUMENTS.get(document.objectKey)
    if (!stored) {
      return new Response("This document is no longer available in storage.", {
        status: 404,
        headers,
      })
    }

    // Stream the PDF through the same Access-protected route.
    return new Response(stored.body, {
      headers: {
        ...headers,
        "Content-Type": "application/pdf",
        "Content-Length": String(stored.size),
        "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(document.originalName).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)}`,
        "X-Content-Type-Options": "nosniff",
      },
    })
  } catch (error) {
    console.error("dashboard_document_read_failed", {
      sessionId,
      error: String(error),
    })
    return new Response("Could not load this document. Try again.", {
      status: 503,
      headers,
    })
  }
}
