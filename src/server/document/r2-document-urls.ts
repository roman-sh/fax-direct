/** Signs operation-specific, temporary access to private R2 documents. */
import { AwsClient } from "aws4fetch"

const URL_LIFETIME_SECONDS = 60 * 60

export type R2DocumentUrlConfig = {
  accountId: string
  bucketName: string
  accessKeyId: string
  secretAccessKey: string
}

export type R2DocumentUrls = {
  readUrl: string
  writeUrl: string
}

/**
 * Signs GET and PUT access to the session's existing R2 object.
 * CloudConvert uses both URLs for input and PDF output; preview uses only the
 * read URL. Recipients get temporary object access, not our signing secret.
 *
 * @param objectKey - Session document key used for both input and PDF output.
 * @param config - R2 endpoint details and server-only signing credentials.
 * @returns Read and write URLs, each valid for one hour.
 */
export async function createR2DocumentUrls(
  objectKey: string,
  config: R2DocumentUrlConfig
): Promise<R2DocumentUrls> {
  const signer = new AwsClient({
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
    region: "auto",
    service: "s3",
  })
  const objectUrl = new URL(
    `https://${config.accountId}.r2.cloudflarestorage.com/${encodeURIComponent(config.bucketName)}/${encodeURIComponent(objectKey)}`
  )
  objectUrl.searchParams.set("X-Amz-Expires", String(URL_LIFETIME_SECONDS))

  const [readRequest, writeRequest] = await Promise.all([
    signer.sign(new Request(objectUrl), { aws: { signQuery: true } }),
    signer.sign(new Request(objectUrl, { method: "PUT" }), {
      aws: { signQuery: true },
    }),
  ])

  return {
    readUrl: readRequest.url,
    writeUrl: writeRequest.url,
  }
}
