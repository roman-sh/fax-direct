/**
 * Owns sale creation, webhook-driven payment confirmation, and conversion reporting.
 *
 * The endpoint establishes one instance per browser session. Durable steps
 * load the server-owned checkout inputs, create the hosted PayMe sale, and
 * persist its provider details before they are published to the browser, then
 * wait for a successful webhook before marking the session paid and starting
 * the fax-delivery Workflow.
 */
import {
  WorkflowEntrypoint,
  type WorkflowEvent,
  type WorkflowStep,
} from "cloudflare:workers"
import currency from "currency.js"

import { reportGoogleAdsConversion } from "@/server/analytics/google-ads.service"
import { getMarketConfig } from "@/server/config/market-config.service"
import type { FaxDeliveryWorkflowParams } from "@/server/fax/fax-delivery.workflow"
import {
  PayMeService,
  type GeneratePayMeSaleInput,
  type GeneratePayMeSaleResult,
} from "@/server/payment/payme.service"
import { PAYMENT_COMPLETED_EVENT } from "@/server/payment/payment.constants"
import { PaymentRepository } from "@/server/payment/payment.repository"
import { PAYMENT_STATUS } from "@/shared/session/fax-session-status"

export type PaymentWorkflowParams = {
  sessionId: string
}

/** Runs one durable payment lifecycle for a browser session. */
export class PaymentWorkflow extends WorkflowEntrypoint<
  CloudflareEnv,
  PaymentWorkflowParams
> {
  async run(
    event: Readonly<WorkflowEvent<PaymentWorkflowParams>>,
    step: WorkflowStep
  ): Promise<GeneratePayMeSaleResult> {
    const { sessionId } = event.payload

    // Persist that payment creation is running before contacting PayMe. This
    // keeps the waiting state authoritative across browser refreshes.
    await step.do("set-payment-initiated", async () => {
      await this.env.FAX_SESSIONS
        .getByName(sessionId)
        .setPaymentStatus(PAYMENT_STATUS.initiated)
    })

    const saleInput = await step.do("load-payment-input", async () => {
      const [session, config] = await Promise.all([
        this.env.FAX_SESSIONS.getByName(sessionId).getSession(),
        getMarketConfig("IL", this.env.MARKET_CONFIG),
      ])

      // The summary card is available only after the server-owned quote has
      // been stored. PayMe accepts its amount as integer minor units.
      const quote = session.quote!

      return {
        amountMinorUnits: currency(quote.amount).intValue,
        callbackUrl: this.env.PAYME_CALLBACK_URL,
        language: config.payment.language,
        productName: config.payment.productName,
        returnUrl: this.env.PAYME_RETURN_URL,
        transactionId: sessionId,
      } satisfies GeneratePayMeSaleInput
    })

    let sale: GeneratePayMeSaleResult

    try {
      // The browser should receive a failure promptly instead of waiting for
      // repeated PayMe attempts. A later Pay action can restart the Workflow.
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
      await this.env.FAX_SESSIONS
        .getByName(sessionId)
        .setPaymentStatus(PAYMENT_STATUS.failed)

      // Preserve the provider failure as the Workflow's terminal error.
      throw error
    }

    // D1 persistence is safe to replay: the session primary key makes a repeat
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
      await this.env.FAX_SESSIONS
        .getByName(sessionId)
        .setCheckout(sale.checkoutUrl)
    })

    const paymentCompleted = await step.waitForEvent(
      "wait-for-payment-completed",
      {
        // Default timeout: 24 hours from this wait; expiry ends payment waiting.
        type: PAYMENT_COMPLETED_EVENT,
      }
    )

    await step.do("mark-payment-paid", async () => {
      await new PaymentRepository(this.env.APP_DATABASE).markPaid(sessionId)
    })

    await step.do("publish-payment-paid", async () => {
      await this.env.FAX_SESSIONS.getByName(sessionId).confirmPayment()
    })

    // Delivery reads the paid status from the session DO, so it must start
    // after confirmation is saved there. The session ID identifies the first
    // delivery; createBatch skips an existing instance if this step is replayed.
    // Customer-requested resends use the separate retry endpoint instead.
    await step.do("start-fax-delivery", async () => {
      await this.env.FAX_DELIVERY_WORKFLOW.createBatch([
        {
          id: sessionId,
          params: { sessionId } satisfies FaxDeliveryWorkflowParams,
        },
      ])
    })

    try {
      await step.do("report-google-ads-conversion", async () => {
        const gclid = await this.env.FAX_SESSIONS.getByName(sessionId).getGclid()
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
