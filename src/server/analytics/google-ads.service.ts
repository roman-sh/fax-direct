import { GoogleAuth } from "google-auth-library"

type GoogleServiceAccount = {
  client_email: string
  private_key: string
  project_id: string
}

type GoogleAdsEnvironment = Pick<
  CloudflareEnv,
  | "GOOGLE_ADS_CUSTOMER_ID"
  | "GOOGLE_ADS_CONVERSION_ACTION_ID"
  | "GOOGLE_ADS_SERVICE_ACCOUNT_JSON"
>

export type GoogleAdsConversion = {
  gclid: string
  transactionId: string
  eventTimestamp: string
  conversionValue: number
  currency: string
}

type GoogleAdsIngestResult = {
  requestId: string
  fieldWarnings?: {
    field: string
    description: string
    reason: string
  }[]
}

/**
 * Sends one paid order to Google Ads through the Data Manager API.
 *
 * @param env - Destination IDs and the service-account JSON Worker secret.
 * @param conversion - Click ID, payment time, amount, currency and stable sale ID.
 * @returns Google's ingestion request ID and warnings, not final attribution.
 * @throws When authentication or the conversion request fails; the caller retries.
 */
export async function reportGoogleAdsConversion(
  env: GoogleAdsEnvironment,
  conversion: GoogleAdsConversion
): Promise<GoogleAdsIngestResult> {
  const credentials: GoogleServiceAccount = JSON.parse(
    env.GOOGLE_ADS_SERVICE_ACCOUNT_JSON
  )
  const auth = new GoogleAuth({
    credentials,
    scopes: ["https://www.googleapis.com/auth/datamanager"],
  })
  const accessToken = await auth.getAccessToken()

  const response = await fetch(
    "https://datamanager.googleapis.com/v1/events:ingest",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        "x-goog-user-project": credentials.project_id,
      },
      body: JSON.stringify({
        destinations: [
          {
            operatingAccount: {
              accountType: "GOOGLE_ADS",
              accountId: env.GOOGLE_ADS_CUSTOMER_ID,
            },
            loginAccount: {
              accountType: "GOOGLE_ADS",
              accountId: env.GOOGLE_ADS_CUSTOMER_ID,
            },
            productDestinationId: env.GOOGLE_ADS_CONVERSION_ACTION_ID,
          },
        ],
        events: [
          {
            adIdentifiers: { gclid: conversion.gclid },
            // Reusing the PayMe sale ID lets Google deduplicate retried uploads.
            transactionId: conversion.transactionId,
            eventTimestamp: conversion.eventTimestamp,
            eventSource: "WEB",
            conversionValue: conversion.conversionValue,
            currency: conversion.currency,
          },
        ],
      }),
    }
  )

  if (!response.ok) {
    throw new Error(
      `Google Ads reporting failed (${response.status}): ${await response.text()}`
    )
  }

  return response.json<GoogleAdsIngestResult>()
}

