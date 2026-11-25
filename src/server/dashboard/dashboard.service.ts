import "server-only"

import { getCloudflareContext } from "@opennextjs/cloudflare"
import { inArray } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"

import { mapProgressFactsToSessionFax } from "@/server/fax/fax-polling.mapper"
import {
  faxTransmissionTable,
  type FaxTransmissionRow,
} from "@/server/fax/fax-transmission.schema"
import { paymentTable, type PaymentRow } from "@/server/payment/payment.schema"
import type {
  DashboardData,
  DashboardFax,
  DeliveryStatus,
} from "@/shared/dashboard/dashboard.types"
import type { FaxSessionData } from "@/shared/session/fax-session.types"

const SESSION_LIMIT = 100
const READ_BATCH_SIZE = 6

/**
 * Loads the latest sessions with a recorded transmission or checkout.
 * D1 supplies attempt/payment history; session objects supply current recipient
 * and document details. This does not start workflows or update business state.
 */
export async function loadDashboard(): Promise<DashboardData> {
  const { env } = getCloudflareContext()
  const db = drizzle(env.APP_DATABASE)

  // A session can have several retries and checkouts. Select session IDs first,
  // then load all their rows so payment totals count confirmed sales once.
  const recent = await env.APP_DATABASE.prepare(
    `
    SELECT session_id FROM (
      SELECT session_id, submitted_at AS recorded_at FROM fax_transmissions
      UNION ALL
      SELECT session_id, created_at AS recorded_at FROM payments
    )
    GROUP BY session_id
    ORDER BY MAX(julianday(recorded_at)) DESC, session_id
    LIMIT ?
  `
  )
    .bind(SESSION_LIMIT)
    .all<{ session_id: string }>()

  const ids = recent.results.map((row) => row.session_id)
  const faxes: DashboardFax[] = []

  if (ids.length) {
    const [transmissions, payments] = await Promise.all([
      db
        .select()
        .from(faxTransmissionTable)
        .where(inArray(faxTransmissionTable.sessionId, ids)),
      db
        .select()
        .from(paymentTable)
        .where(inArray(paymentTable.sessionId, ids)),
    ])

    // Bound parallel DO/R2 reads; a missing session must not hide its D1 history.
    for (let start = 0; start < ids.length; start += READ_BATCH_SIZE) {
      const batch = await Promise.all(
        ids.slice(start, start + READ_BATCH_SIZE).map(async (sessionId) => {
          const attempts = transmissions.filter(
            (row) => row.sessionId === sessionId
          )
          const sales = payments.filter((row) => row.sessionId === sessionId)
          let session: FaxSessionData | null = null
          let documentState: DashboardFax["documentState"] = "unknown"

          try {
            session = await env.FAX_SESSIONS.getByName(sessionId).getSession()
          } catch (error) {
            console.error("dashboard_session_read_failed", {
              sessionId,
              error: String(error),
            })
          }

          if (session) {
            documentState = "not-ready"
            if (
              session.document?.status === "ready" &&
              session.document.format === "pdf"
            ) {
              try {
                documentState = (await env.FAX_DOCUMENTS.head(
                  session.document.objectKey
                ))
                  ? "available"
                  : "unavailable"
              } catch (error) {
                documentState = "unknown"
                console.error("dashboard_document_lookup_failed", {
                  sessionId,
                  error: String(error),
                })
              }
            }
          }

          return buildDashboardFax(
            sessionId,
            attempts,
            sales,
            session,
            documentState
          )
        })
      )
      faxes.push(...batch)
    }
  }

  return {
    faxes: faxes.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    loadedAt: new Date().toISOString(),
    sessionLimit: SESSION_LIMIT,
    environment:
      env.R2_BUCKET_NAME === "fax-direct-documents"
        ? "Production"
        : "Development",
  }
}

/** Builds a browser-safe view without checkout URLs, R2 keys or credentials. */
function buildDashboardFax(
  sessionId: string,
  transmissions: FaxTransmissionRow[],
  paymentRows: PaymentRow[],
  session: FaxSessionData | null,
  documentState: DashboardFax["documentState"]
): DashboardFax {
  const attempts = transmissions.toSorted((a, b) =>
    timestamp(a.submittedAt).localeCompare(timestamp(b.submittedAt))
  )
  const sales = paymentRows.toSorted((a, b) =>
    timestamp(a.createdAt).localeCompare(timestamp(b.createdAt))
  )
  const latestAttempt = attempts.at(-1)
  const paidSales = sales.filter((sale) => sale.status === "paid")
  const selectedSale =
    paidSales.at(-1) ??
    sales.findLast((sale) => sale.status === "pending") ??
    sales.at(-1)
  const storedFax = latestAttempt
    ? mapProgressFactsToSessionFax(latestAttempt)
    : null
  const delivery: DeliveryStatus =
    session?.fax?.status ??
    storedFax?.status ??
    (session?.document?.status === "processing" ? "preparing" : "not-sent")
  const pages =
    session?.fax?.pagesSubmitted ??
    latestAttempt?.pagesSubmitted ??
    (session?.document?.status === "ready" ? session.document.pageCount : null)
  const payment = paidSales.length
    ? "paid"
    : selectedSale?.status === "pending"
      ? "pending"
      : selectedSale?.status === "failed"
        ? "failed"
        : delivery === "delivered"
          ? "unpaid"
          : "not-due"
  const activity: DashboardFax["activity"] = []

  for (const attempt of attempts) {
    const state = mapProgressFactsToSessionFax(attempt)
    activity.push({
      id: `submitted-${attempt.transactionId}`,
      time: timestamp(attempt.submittedAt),
      message: `Transmission ${attempt.transactionId} submitted.`,
    })
    // D1's updated_at is the time we saved the latest provider result. Use that
    // for the activity log; the provider's completion timestamp stays separate.
    if (attempt.providerStatus !== null) {
      activity.push({
        id: `updated-${attempt.transactionId}`,
        time: timestamp(attempt.updatedAt),
        message: `Transmission ${attempt.transactionId}: ${describeStatus(state.status)}. ${attempt.pagesSent}/${attempt.pagesSubmitted} pages. Provider status ${attempt.providerStatus}${state.error ? ` · ${state.error}` : ""}.`,
      })
    }
  }
  for (const sale of sales) {
    activity.push({
      id: `created-${sale.payMeSaleId}`,
      time: timestamp(sale.createdAt),
      message: `${paymentMethod(sale.paymentMethod)} checkout created (${sale.currency} ${(sale.amountMinorUnits / 100).toFixed(2)}).`,
    })
    if (sale.status === "paid" || sale.status === "failed") {
      activity.push({
        id: `updated-${sale.payMeSaleId}`,
        time: timestamp(sale.updatedAt),
        message:
          sale.status === "paid"
            ? `Payment confirmed: ${sale.payMeSaleId}.`
            : `Payment failed: ${sale.payMeSaleId}.`,
      })
    }
  }

  return {
    id: sessionId,
    sessionId,
    createdAt: [
      ...attempts.map((row) => timestamp(row.submittedAt)),
      ...sales.map((row) => timestamp(row.createdAt)),
    ].sort()[0],
    recipient: session?.recipient?.displayValue ?? null,
    filename: session?.document?.originalName ?? null,
    sizeKb: session?.document
      ? Math.ceil(session.document.sizeBytes / 1024)
      : null,
    pages,
    documentPages:
      session?.document?.status === "ready" ? session.document.pageCount : null,
    pagesSent: session?.fax
      ? session.fax.pagesSent
      : (latestAttempt?.pagesSent ?? null),
    delivery,
    payment,
    amount: selectedSale
      ? selectedSale.amountMinorUnits / 100
      : session?.quote
        ? Number(session.quote.amount)
        : null,
    currency: selectedSale?.currency ?? session?.quote?.currency ?? "ILS",
    collectedAmount:
      paidSales
        .filter((sale) => sale.currency === "ILS")
        .reduce((sum, sale) => sum + sale.amountMinorUnits, 0) / 100,
    method: selectedSale
      ? paymentMethod(selectedSale.paymentMethod)
      : undefined,
    saleId: selectedSale?.payMeSaleId,
    paidAt:
      selectedSale?.status === "paid"
        ? timestamp(selectedSale.updatedAt)
        : undefined,
    sessionAvailable: Boolean(session?.document || session?.recipient),
    documentState,
    attempts: attempts.map((attempt) => {
      const state = mapProgressFactsToSessionFax(attempt)
      return {
        id: attempt.transactionId,
        time: timestamp(attempt.submittedAt),
        completedAt: attempt.completedAt,
        result: describeStatus(state.status),
        detail: `${attempt.pagesSent}/${attempt.pagesSubmitted} pages${state.error ? ` · ${state.error}` : ""}`,
        providerStatus: attempt.providerStatus,
      }
    }),
    payments: sales.map((sale) => ({
      id: sale.payMeSaleId,
      method: paymentMethod(sale.paymentMethod),
      amount: sale.amountMinorUnits / 100,
      currency: sale.currency,
      status: sale.status,
      createdAt: timestamp(sale.createdAt),
      updatedAt: timestamp(sale.updatedAt),
    })),
    activity: activity.sort((a, b) => a.time.localeCompare(b.time)),
  }
}

/** SQLite CURRENT_TIMESTAMP is UTC but omits the timezone suffix. */
function timestamp(value: string): string {
  return new Date(
    /[zZ]|[+-]\d{2}:\d{2}$/.test(value) ? value : `${value.replace(" ", "T")}Z`
  ).toISOString()
}

function describeStatus(status: DeliveryStatus): string {
  return {
    queued: "Queued",
    sending: "Sending",
    finalizing: "Finalizing",
    service_delayed: "Delayed",
    delivered: "Delivered",
    failed: "Failed",
    preparing: "Preparing",
    "not-sent": "Not sent",
  }[status]
}

/** "multi" identifies the hosted checkout, not the buyer's final payment method. */
function paymentMethod(method: string): string {
  return (
    (
      {
        bit: "Bit",
        multi: "PayMe checkout",
        "apple-pay": "Apple Pay",
        "google-pay": "Google Pay",
      } as Record<string, string>
    )[method] ?? method
  )
}
