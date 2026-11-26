/**
 * Stores PayMe sales in D1. The payment Workflow creates each sale record and
 * marks it paid after receiving the successful webhook event.
 */
import { eq, sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"

import {
  paymentTable,
  type NewPaymentRow,
} from "@/server/payment/payment.schema"
import { PAYMENT_STATUS } from "@/shared/session/fax-session-status"

type PaymentDatabase = ReturnType<typeof createPaymentDatabase>

/** Provider sale details stored after PayMe creates the hosted checkout. */
export type CreatePayment = Omit<
  NewPaymentRow,
  "status" | "receiptNumber" | "createdAt" | "updatedAt"
>

/** Creates a typed Drizzle client over the Worker's global D1 binding. */
function createPaymentDatabase(database: D1Database) {
  return drizzle(database, {
    logger: false,
    schema: {
      paymentTable,
    },
  })
}

/** Groups the supported D1 operations for global payment state. */
export class PaymentRepository {
  private readonly db: PaymentDatabase

  constructor(database: D1Database) {
    this.db = createPaymentDatabase(database)
  }

  /** Stores one successfully created PayMe sale with pending status. */
  async create(payment: CreatePayment): Promise<void> {
    // A replayed durable step must not replace or reset an existing sale.
    await this.db
      .insert(paymentTable)
      .values(payment)
      .onConflictDoNothing({ target: paymentTable.payMeSaleId })
      .run()
  }

  /** Marks a sale paid and assigns its receipt number in the same database write. */
  async markPaid(payMeSaleId: string, sessionId: string): Promise<void> {
    const record = await this.db
      .update(paymentTable)
      .set({
        status: PAYMENT_STATUS.paid,
        // Each confirmed sale gets one receipt number; repeated confirmations
        // must reuse it. Allocate in this UPDATE so simultaneous confirmations
        // cannot read the same maximum and assign the same next number.
        receiptNumber: sql`
          COALESCE( -- Returns the first non-NULL value: the existing number, otherwise the next number.
            ${paymentTable.receiptNumber}, -- Keep this sale's number if already assigned.
            (
              SELECT COALESCE(MAX(${paymentTable.receiptNumber}), 0) + 1 -- Highest issued number + 1; start at 1 when none exist.
              FROM ${paymentTable} -- One receipt sequence shared by all sales.
            )
          )
        `,
        updatedAt: sql`CURRENT_TIMESTAMP`,
      })
      .where(eq(paymentTable.payMeSaleId, payMeSaleId))
      .returning({ payMeSaleId: paymentTable.payMeSaleId })
      .get()

    if (!record) {
      throw new Error(
        `Payment sale ${payMeSaleId} for session ${sessionId} was not found.`
      )
    }
  }
}
