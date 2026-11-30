/**
 * Implements Fax Direct's InterFAX REST boundary for submission and status.
 * Orchestration and persistence remain elsewhere.
 */
import {
  INTERFAX_BASE_URL,
  INTERFAX_CHUNK_BYTES,
  INTERFAX_DIRECT_LIMIT_BYTES,
  INTERFAX_DOCUMENT_ORIGIN,
  INTERFAX_FINE_RESOLUTION,
  INTERFAX_SINGLE_ATTEMPT,
} from "@/config"
import {
  interfaxFaxBatchSchema,
  interfaxFaxSchema,
  type InterfaxFax,
} from "@/server/fax/interfax.schema"
import {
  createRejectedRequestError,
  InterfaxServiceError,
  readJson,
} from "@/server/fax/interfax.error"

type InterfaxEnvironment = Pick<
  CloudflareEnv,
  "INTERFAX_USERNAME" | "INTERFAX_PASSWORD"
>

/** Reads the entire prepared PDF or an exact byte range. */
export type InterfaxDocumentSource = {
  sizeBytes: number
  read(range?: { offset: number; length: number }): Promise<ArrayBuffer>
}

export type SendFaxInput = {
  document: InterfaxDocumentSource
  faxNumber: string
  reference: string
}

export type SendFaxResult = {
  transactionId: string
}

export {
  InterfaxServiceError,
  type InterfaxServiceErrorCode,
} from "@/server/fax/interfax.error"

/**
 * Creates a provider client from Cloudflare bindings. Supplying the bindings
 * explicitly keeps the service usable from both Next handlers and Workflows.
 */
export function createInterfaxService(
  env: InterfaxEnvironment
): InterfaxService {
  return new InterfaxService(env.INTERFAX_USERNAME, env.INTERFAX_PASSWORD)
}

/** Submits faxes and reads individual transactions or batches of statuses. */
export class InterfaxService {
  private readonly authorization: string

  constructor(username: string, password: string) {
    if (!username || !password) {
      throw new InterfaxServiceError(
        "INVALID_CONFIGURATION",
        "InterFAX credentials are not configured."
      )
    }

    this.authorization = createBasicAuthorization(username, password)
  }

  /**
   * Sends PDFs up to 8 MiB as the fax request body. For larger PDFs, upload
   * the bytes to the Documents API first, then send a reference to that upload.
   * Both paths submit the fax once. A lost response could mean InterFAX already
   * accepted the fax, so retrying that POST could send it twice.
   */
  async sendFax({
    document,
    faxNumber,
    reference,
  }: SendFaxInput): Promise<SendFaxResult> {
    const url = new URL("/outbound/faxes", INTERFAX_BASE_URL)
    url.searchParams.set("faxNumber", faxNumber)
    url.searchParams.set("reference", reference)
    url.searchParams.set("resolution", INTERFAX_FINE_RESOLUTION)
    url.searchParams.set("retriesToPerform", INTERFAX_SINGLE_ATTEMPT)
    url.searchParams.set("pageHeader", "N")

    let contentType = "application/pdf"
    let body: ArrayBuffer | string

    if (document.sizeBytes <= INTERFAX_DIRECT_LIMIT_BYTES) {
      body = await readDocument(document)
    } else {
      const location = await this.uploadDocument(document)
      // InterFAX expects one MIME part with a Content-Location header and no
      // PDF bytes. The boundary marks the part, and the blank line ends its headers.
      const boundary = `fax-direct-${crypto.randomUUID()}`
      contentType = `multipart/mixed; boundary=${boundary}`
      body = `--${boundary}\r\nContent-Location: ${location}\r\n\r\n--${boundary}--`
    }

    const response = await fetch(url, {
      method: "POST",
      headers: {
        Accept: "application/json",
        Authorization: this.authorization,
        "Content-Type": contentType,
      },
      body,
    })

    if (response.status !== 201) {
      throw await createRejectedRequestError("Fax submission failed", response)
    }

    // InterFAX returns the created fax URL in Location, for example
    // `/outbound/faxes/1727669354`; its last segment is the transaction ID.
    const location = response.headers.get("Location")

    if (!location) {
      throw new InterfaxServiceError(
        "INVALID_PROVIDER_RESPONSE",
        "InterFAX accepted the fax without returning its Location header.",
        response.status
      )
    }

    return {
      transactionId: readTransactionId(location),
    }
  }

  /**
   * Reserves an upload using the PDF's name and total size. InterFAX returns the
   * document URL in Location. Once all ranges are uploaded, that URL is ready
   * to use as Content-Location in the separate fax request.
   */
  private async uploadDocument(document: InterfaxDocumentSource): Promise<string> {
    const url = new URL("/outbound/documents", INTERFAX_BASE_URL)
    url.searchParams.set("size", String(document.sizeBytes))
    // Converted uploads can still have an image or Office filename in R2.
    url.searchParams.set("name", "document.pdf")
    const headers = { Accept: "application/json", Authorization: this.authorization }
    const response = await fetch(url, { method: "POST", headers })

    if (response.status !== 201) {
      throw await createRejectedRequestError("Document upload initialization failed", response)
    }

    await response.body?.cancel()
    const location = readDocumentLocation(response.headers.get("Location"))
    // Send the chunk requests through our tunnel. The fax request will use the
    // provider's own URL so InterFAX can resolve its uploaded document.
    const uploadUrl = new URL(location.pathname, INTERFAX_BASE_URL)

    try {
      // Read and send one range at a time. Only the final chunk can be shorter.
      for (let offset = 0; offset < document.sizeBytes; offset += INTERFAX_CHUNK_BYTES) {
        const length = Math.min(INTERFAX_CHUNK_BYTES, document.sizeBytes - offset)
        const chunk = await readDocument(document, { offset, length })
        const end = offset + length - 1 // InterFAX includes the last byte in Range.
        const result = await fetch(uploadUrl, {
          method: "POST",
          headers: { ...headers, Range: `bytes=${offset}-${end}` },
          body: chunk,
        })

        if (!result.ok) {
          throw await createRejectedRequestError(`Document chunk ${offset}-${end} failed`, result)
        }

        await result.body?.cancel()
      }
    } catch (error) {
      // The fax hasn't been submitted yet, so we can delete the partial upload.
      // If cleanup also fails, report it separately and surface the chunk error.
      try {
        const result = await fetch(uploadUrl, { method: "DELETE", headers })
        await result.body?.cancel()
        if (!result.ok) console.warn("interfax_document_cleanup_failed", { status: result.status })
      } catch (cleanupError) {
        console.warn("interfax_document_cleanup_failed", cleanupError)
      }
      throw error
    }

    return location.href
  }

  /** Reads one transaction's delivery details without sending or resending a fax. */
  async getFax(transactionId: string): Promise<InterfaxFax> {
    const url = new URL(
      `/outbound/faxes/${encodeURIComponent(transactionId)}`,
      INTERFAX_BASE_URL
    )
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        Authorization: this.authorization,
      },
    })

    if (!response.ok) {
      throw await createRejectedRequestError("Fax details lookup failed", response)
    }

    return interfaxFaxSchema.parse(await response.json())
  }

  /** Reads InterFAX's rendered fax pages as PDF, while the provider retains them. */
  async getFaxImage(transactionId: string): Promise<ReadableStream<Uint8Array>> {
    const url = new URL(
      `/outbound/faxes/${encodeURIComponent(transactionId)}/image`,
      INTERFAX_BASE_URL
    )
    url.searchParams.set("format", "pdf")

    const response = await fetch(url, {
      headers: {
        Accept: "application/pdf",
        Authorization: this.authorization,
      },
    })

    if (!response.ok) {
      throw await createRejectedRequestError("Fax image lookup failed", response)
    }

    if (!response.body) {
      throw new InterfaxServiceError(
        "INVALID_PROVIDER_RESPONSE",
        "InterFAX returned no fax image.",
        response.status
      )
    }

    return response.body
  }

  /**
   * Retrieves many fax records in one provider request. InterFAX may return
   * them in a different order than requested, so callers must match by `id`.
   */
  async getFaxes(transactionIds: readonly string[]): Promise<InterfaxFax[]> {
    if (transactionIds.length === 0) {
      return []
    }

    const url = new URL("/outbound/search", INTERFAX_BASE_URL)
    url.searchParams.set("ids", transactionIds.join(","))

    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        Authorization: this.authorization,
      },
    })

    if (!response.ok) {
      throw await createRejectedRequestError(
        "Fax status lookup failed",
        response
      )
    }

    const body = await readJson(response)
    const result = interfaxFaxBatchSchema.safeParse(body)

    if (!result.success) {
      throw new InterfaxServiceError(
        "INVALID_PROVIDER_RESPONSE",
        "InterFAX returned an invalid fax status response.",
        response.status,
        null,
        { cause: result.error }
      )
    }

    return result.data
  }
}

// -----------------------------------------------------------------------------
// HELPERS
// -----------------------------------------------------------------------------

/** Verifies the storage adapter returned the exact requested bytes. */
async function readDocument(
  document: InterfaxDocumentSource,
  range?: Parameters<InterfaxDocumentSource["read"]>[0]
): Promise<ArrayBuffer> {
  const bytes = await document.read(range)
  const expected = range?.length ?? document.sizeBytes

  if (bytes.byteLength !== expected) {
    throw new InterfaxServiceError(
      "INVALID_DOCUMENT_SOURCE",
      `Expected ${expected} document bytes, received ${bytes.byteLength}.`
    )
  }

  return bytes
}

/** Normalizes relative or absolute document URLs to the provider's origin. */
function readDocumentLocation(location: string | null): URL {
  const url = location ? URL.parse(location, INTERFAX_DOCUMENT_ORIGIN) : null

  if (!url || !/^\/outbound\/documents\/[^/]+$/.test(url.pathname)) {
    throw new InterfaxServiceError(
      "INVALID_PROVIDER_RESPONSE",
      "InterFAX returned a Location without an outbound document ID."
    )
  }

  // Keep the document ID as returned. It can contain letters and punctuation.
  return new URL(url.pathname, INTERFAX_DOCUMENT_ORIGIN)
}

/** Creates an RFC 7617 Basic authorization value using UTF-8 credentials. */
function createBasicAuthorization(username: string, password: string): string {
  const bytes = new TextEncoder().encode(`${username}:${password}`)
  let binary = ""

  for (const byte of bytes) {
    binary += String.fromCharCode(byte)
  }

  return `Basic ${btoa(binary)}`
}

/** Extracts the provider transaction ID from the created fax's Location. */
function readTransactionId(location: string): string {
  let transactionId: string | undefined

  try {
    transactionId = new URL(location, INTERFAX_BASE_URL).pathname
      .split("/")
      .filter(Boolean)
      .at(-1)
  } catch (error) {
    throw new InterfaxServiceError(
      "INVALID_PROVIDER_RESPONSE",
      "InterFAX returned an invalid Location header.",
      null,
      null,
      { cause: error }
    )
  }

  if (!transactionId) {
    throw new InterfaxServiceError(
      "INVALID_PROVIDER_RESPONSE",
      "InterFAX returned a Location without a transaction ID."
    )
  }

  return transactionId
}
