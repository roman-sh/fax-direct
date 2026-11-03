/**
 * Defines the global D1 representation of submitted faxes. This schema is
 * intentionally separate from FaxSession's per-object SQLite schema: D1 lets
 * the polling coordinator find and update transmissions across all sessions.
 */
import { sql } from "drizzle-orm"
import { check, index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

/** One global D1 record for one InterFAX transaction. */
export const faxTransmissionTable = sqliteTable(
  "fax_transmissions",
  {
    transactionId: text("transaction_id").primaryKey(),
    sessionId: text("session_id").notNull(),
    // Legacy column retained for existing databases; no longer used by delivery.
    deliveryAttempt: integer("delivery_attempt")
      .notNull()
      .default(1),
    providerStatus: integer("provider_status"),
    pagesSubmitted: integer("pages_submitted").notNull(),
    pagesSent: integer("pages_sent").notNull(),
    submittedAt: text("submitted_at").notNull(),
    // UTC ISO timestamp; existing rows may have no recorded page-progress time.
    lastPageProgressAt: text("last_page_progress_at"),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    completedAt: text("completed_at"),
  },
  (table) => [
    index("fax_transmissions_provider_status_idx").on(table.providerStatus),
    index("fax_transmissions_session_id_idx").on(table.sessionId),
    check(
      "fax_transmissions_page_counts",
      sql`${table.pagesSubmitted} >= 0 AND ${table.pagesSent} >= 0`
    ),
    check(
      "fax_transmissions_delivery_attempt",
      sql`${table.deliveryAttempt} >= 1`
    ),
  ]
)

export type FaxTransmissionRow = typeof faxTransmissionTable.$inferSelect
export type NewFaxTransmissionRow = typeof faxTransmissionTable.$inferInsert
