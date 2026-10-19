/** Signs operation-specific, temporary access to private R2 documents. */
import { AwsClient } from "aws4fetch"

const URL_LIFETIME_SECONDS = 60 * 60

export type R2DocumentUrls = {
  readUrl: string
  writeUrl: string
}

/**
 * Signs GET and PUT access to a private R2 object.
 * CloudConvert uses both URLs for input and PDF output; preview uses only the
 * read URL. Recipients get temporary object access, not our signing secret.
 *
 * @param objectKey - Object key to grant temporary access to.
 * @param env - Worker bindings containing R2 endpoint details and credentials.
 * @returns Read and write URLs, each valid for one hour.
 * @throws If R2 signing configuration is missing or signing fails.
 */
export async function createR2DocumentUrls(
  objectKey: string,
  env: CloudflareEnv
): Promise<R2DocumentUrls> {
  const accountId = env.R2_ACCOUNT_ID
  const bucketName = env.R2_BUCKET_NAME
  const accessKeyId = env.R2_ACCESS_KEY_ID
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY

  // OpenNext types allow missing credentials; our signer requires them.
  // Check here once so callers need neither duplicate checks nor type assertions.
  if (!accountId || !bucketName || !accessKeyId || !secretAccessKey) {
    throw new Error("R2 URL signing is not configured.")
  }

  const signer = new AwsClient({
    accessKeyId,
    secretAccessKey,
    region: "auto",
    service: "s3",
  })
  const objectUrl = new URL(
    `https://${accountId}.r2.cloudflarestorage.com/${encodeURIComponent(bucketName)}/${encodeURIComponent(objectKey)}`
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
