/**
 * InterFAX is reached through a Cloudflare Tunnel rather than directly. Its edge
 * returns 401 before evaluating Basic auth when X-Forwarded-For contains an IPv6
 * address, which is how requests from Cloudflare Workers arrive. The tunnel sends
 * traffic through nginx, which removes X-Forwarded-For before proxying the request
 * to https://rest.interfax.net. Direct routing is safe only after InterFAX accepts
 * IPv6 client addresses correctly.
 */

export const INTERFAX_BASE_URL = "https://interfax.fax.direct"
/** Provider origin used in references to documents already uploaded to InterFAX. */
export const INTERFAX_DOCUMENT_ORIGIN = "https://rest.interfax.net"

/** Maximum PDF size accepted in a single fax submission request. */
export const INTERFAX_DIRECT_LIMIT_BYTES = 8 * 1024 * 1024
/** Maximum prepared PDF size supported by InterFAX's Documents API. */
export const INTERFAX_DOCUMENT_LIMIT_BYTES = 20 * 1024 * 1024

export const INTERFAX_CHUNK_BYTES = 1024 * 1024
export const INTERFAX_FINE_RESOLUTION = "Fine"
export const INTERFAX_SINGLE_ATTEMPT = "1"
