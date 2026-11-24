const CROCKFORD_BASE32_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
const SESSION_ID_LENGTH = 12
const SESSION_ID_GROUP_LENGTH = 4

function formatSessionId(id: string): string {
  return id
    .match(new RegExp(`.{1,${SESSION_ID_GROUP_LENGTH}}`, "g"))!
    .join("-")
}

/** Generates a random 12-character session code, grouped as XXXX-XXXX-XXXX. */
export function createFaxSessionId(): string {
  const randomBytes = crypto.getRandomValues(
    new Uint8Array(SESSION_ID_LENGTH)
  )
  const id = Array.from(
    randomBytes,
    (value) => CROCKFORD_BASE32_ALPHABET[value & 31]
  ).join("")

  return formatSessionId(id)
}
