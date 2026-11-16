/**
 * Owns sale creation, webhook-driven payment confirmation, and conversion reporting.
 *
 * The payment endpoint starts or retries an instance for the requested method
 * and browser session, independently of fax delivery.
 * Durable steps load the server-owned checkout inputs, create the hosted PayMe
 * sale, and persist its provider details before publishing them to the browser.
 * A successful webhook marks the session paid and ensures delivery is scheduled.
 */
import {
  WorkflowEntrypoint,
  type WorkflowEvent,
  type WorkflowStep,
} from "cloudflare:workers"
import currency from "currency.js"

import { reportGoogleAdsConversion } from "@/server/analytics/google-ads.service"
import { getMarketConfig } from "@/server/config/market-config.service"
import {
  PayMeService,
  type GeneratePayMeSaleInput,
  type GeneratePayMeSaleResult,
} from "@/server/payment/payme.service"
import { PAYMENT_COMPLETED_EVENT } from "@/server/payment/payment.constants"
import { PaymentRepository } from "@/server/payment/payment.repository"
import type { PaymentMethod } from "@/shared/payment/payment-method"
import { PAYMENT_STATUS } from "@/shared/session/fax-session-status"

export type PaymentWorkflowParams = {
  sessionId: string
  method: PaymentMethod
}

/** Runs one payment workflow per payment method. */
export class PaymentWorkflow extends WorkflowEntrypoint<
  CloudflareEnv,
  PaymentWorkflowParams
> {
  async run(
    event: Readonly<WorkflowEvent<PaymentWorkflowParams>>,
    step: WorkflowStep
  ): Promise<GeneratePayMeSaleResult> {
    const { sessionId, method } = event.payload
    const session = this.env.FAX_SESSIONS.getByName(sessionId)

    const saleInput = await step.do("load-payment-input", async () => {
      const [snapshot, config] = await Promise.all([
        session.getSession(),
        getMarketConfig("IL", this.env.MARKET_CONFIG),
      ])

      // The recipient endpoint stores the server-owned quote before delivery.
      // PayMe accepts its amount as integer minor units.
      const quote = snapshot.quote!

      return {
        amountMinorUnits: currency(quote.amount).intValue,
        callbackUrl: this.env.PAYME_CALLBACK_URL,
        language: config.payment.language,
        method,
        productName: config.payment.productName,
        returnUrl: this.env.PAYME_RETURN_URL,
        // Cloudflare exposes the ID supplied to createBatch() as event.instanceId.
        // The payment route sets it to `${method}-${sessionId}`. PayMe echoes it
        // back so the webhook can signal this workflow.
        transactionId: event.instanceId,
      } satisfies GeneratePayMeSaleInput
    })

    // Persist that payment creation is running before contacting PayMe. This
    // keeps the waiting state authoritative across browser refreshes.
    await step.do("set-payment-initiated", async () => {
      await session.updatePaymentCheckout(method, {
        status: PAYMENT_STATUS.initiated,
      })
    })

    let sale: GeneratePayMeSaleResult

    try {
      // Limit PayMe retries so the browser receives a failure promptly.
      sale = await step.do(
        "create-payme-sale",
        {
          retries: {
            limit: 1,
            delay: 0,
          },
          timeout: "30 seconds",
        },
        async () =>
          new PayMeService(
            this.env.PAYME_SELLER_ID,
            this.env.PAYME_BASE_URL
          ).generateSale(saleInput)
      )
    } catch (error) {
      // PayMe failed before producing a sale. Publish the browser-facing
      // failure through the session's existing WebSocket path.
      await session.updatePaymentCheckout(method, {
        status: PAYMENT_STATUS.failed,
      })

      // Preserve the provider failure as the Workflow's terminal error.
      throw error
    }

    // D1 persistence is safe to replay: the sale primary key makes a repeat
    // insert a no-op while this Workflow continues with its cached PayMe sale.
    await step.do("save-payment-to-d1", async () => {
      await new PaymentRepository(this.env.APP_DATABASE).create({
        sessionId,
        payMeSaleId: sale.payMeSaleId,
        payMeSaleCode: sale.payMeSaleCode,
        checkoutUrl: sale.checkoutUrl,
        amountMinorUnits: sale.price,
        currency: sale.currency,
        paymentMethod: sale.paymentMethod,
      })
    })

    // Expose the checkout only after its PayMe sale is durably stored in D1.
    await step.do("set-session-checkout", async () => {
      await session.updatePaymentCheckout(method, {
        status: PAYMENT_STATUS.pending,
        checkoutUrl: sale.checkoutUrl,
      })
    })

    const paymentCompleted = await step.waitForEvent(
      "wait-for-payment-completed",
      {
        // Default timeout: 24 hours from this wait; expiry ends payment waiting.
        type: PAYMENT_COMPLETED_EVENT,
      }
    )

    await step.do("mark-payment-paid", async () => {
      await new PaymentRepository(this.env.APP_DATABASE).markPaid(
        sale.payMeSaleId,
        sessionId
      )
    })

    await step.do("publish-payment-paid", async () => {
      await session.updatePaymentCheckout(method, {
        status: PAYMENT_STATUS.paid,
        checkoutUrl: sale.checkoutUrl,
      })
    })

    await step.do("ensure-fax-delivery", async () => {
      // Both send paths use the session ID. createBatch skips an existing
      // delivery Workflow, including one that has already completed or failed.
      await this.env.FAX_DELIVERY_WORKFLOW.createBatch([
        { id: sessionId, params: { sessionId } },
      ])
    })

    try {
      await step.do("report-google-ads-conversion", async () => {
        const gclid = await session.getGclid()
        if (!gclid) return

        const result = await reportGoogleAdsConversion(this.env, {
          gclid,
          transactionId: sale.payMeSaleId,
          // The checkpointed event keeps the payment time identical on retries.
          eventTimestamp: paymentCompleted.timestamp.toISOString(),
          conversionValue: currency(sale.price, { fromCents: true }).value,
          currency: sale.currency,
        })

        console.info("google_ads_conversion_accepted", {
          saleId: sale.payMeSaleId,
          ...result,
        })
        return result
      })
    } catch (error) {
      // Payment is already recorded; exhausted reporting retries must not undo it.
      console.error("Could not report Google Ads conversion:", error)
    }

    // The created sale remains inspectable as Workflow output after payment.
    return sale
  }
}
