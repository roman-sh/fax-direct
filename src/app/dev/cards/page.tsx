"use client"

import { useState } from "react"
import { CreditCard, FileText, Phone, Send } from "lucide-react"

import marketConfig from "../../../../config/market.il.json"

import { PreviewCase, PreviewPage, useLocalStep } from "@/app/dev/_preview"
import { DocumentStep } from "@/components/fax-flow/document-step"
import { FlowCard, type FaxStep } from "@/components/fax-flow/flow-card"
import { PaymentStep } from "@/components/fax-flow/payment-step"
import { RecipientStep } from "@/components/fax-flow/recipient-step"
import type { PaymentStartState } from "@/components/fax-flow/use-payment"
import { HowItWorks } from "@/components/how-it-works"
import { formatFaxQuote } from "@/lib/format-fax-quote"
import type {
  FaxSessionPayment,
  FaxSessionQuote,
} from "@/shared/session/fax-session.types"

const DOCUMENT = {
  objectKey: "PREVIEW-CARD-DECK",
  originalName: "two_pages.pdf",
  pageCount: 2,
  sizeBytes: 399873,
  format: "pdf",
  status: "ready",
} as const

const QUOTE: FaxSessionQuote = {
  amount: marketConfig.price.amount,
  currency: "ILS",
}

// Public stand-in only: the UI examples must not request a real session PDF.
const PREVIEW_PDF_URL = "https://cdn.simplepdf.com/simple-pdf/assets/sample.pdf"

// Inert checkout artwork: never loads PayMe or creates a payment.
const PREVIEW_CHECKOUT_HTML = `<!doctype html>
<html lang="he" dir="rtl">
<meta charset="utf-8">
<style>
  html, body { margin: 0; height: 100%; }
  body { display: grid; place-items: center; background: white; color: #252018; font: 14px system-ui; }
  main { text-align: center; }
  svg { display: block; width: 160px; height: 160px; margin: auto; }
</style>
<main>
  <svg viewBox="0 0 24 24" aria-label="קוד לדוגמה בלבד" role="img" fill="none" stroke="currentColor" stroke-width="1.5">
    <path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM20 14v3h-3v4M14 20v1M20 20h1M6 6h1M17 6h1M6 17h1"/>
  </svg>
  <p>תצוגת הדגמה בלבד — ללא תשלום</p>
</main>
</html>`

/**
 * The three-card stack at each position in the flow. Every card is rendered,
 * so the collapsed strips can be judged alongside the open one — the part the
 * layout gets wrong when the breakpoint drops the stack entirely.
 */
export default function CardDeckPreview() {
  return (
    <PreviewPage
      title="Card stack"
      intro="The flow's three cards at each position, including the two resend states that are otherwise only reachable by paying for a fax and having it fail."
    >
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline gap-3 border-b border-border pb-2">
          <h2 className="font-mono text-sm font-semibold">How it works</h2>
          <p className="text-sm text-muted-foreground">
            The compact production section shown immediately above the footer.
          </p>
        </div>
        <HowItWorks price={QUOTE} />
      </section>

      <PreviewCase
        label="step 1 — empty"
        note="Nothing chosen yet; includes the external PDF editor link."
      >
        <Deck initialStep={1} hasDocument={false} hasRecipient={false} />
      </PreviewCase>

      <PreviewCase
        label="step 2 — document chosen"
        note="Card 1 collapses to its completed strip."
      >
        <Deck initialStep={2} hasDocument hasRecipient={false} />
      </PreviewCase>

      <PreviewCase
        label="step 3 — summary and payment button"
        note="Click the payment button to reveal an inert Bit checkout preview. No payment request is made."
      >
        <Deck initialStep={3} hasDocument hasRecipient />
      </PreviewCase>

      <PreviewCase
        label="step 3 — Bit checkout inside the card"
        note="The saved checkout replaces the payment button. The embedded content is a harmless example, not PayMe."
      >
        <Deck
          initialStep={3}
          hasDocument
          hasRecipient
          payment={{ status: "pending", checkoutUrl: "about:blank" }}
        />
      </PreviewCase>

      <PreviewCase
        label="step 3 — payment button loading"
        note="Presentation of the checkout-loading state only; no payment request is made."
      >
        <Deck
          initialStep={3}
          hasDocument
          hasRecipient
          paymentStart={{ status: "starting" }}
        />
      </PreviewCase>

      <PreviewCase
        label="step 3 — checkout creation failed"
        note="Creation failure leaves the same payment button available with an inline error."
      >
        <Deck
          initialStep={3}
          hasDocument
          hasRecipient
          payment={{ status: "failed", checkoutUrl: null }}
        />
      </PreviewCase>

      <PreviewCase
        label="step 3 — payment request failed"
        note="Presentation of a request error below the payment action; no request is made."
      >
        <Deck
          initialStep={3}
          hasDocument
          hasRecipient
          paymentStart={{
            status: "error",
            message: "לא הצלחנו לפתוח את התשלום. נסו שוב.",
          }}
        />
      </PreviewCase>

      <PreviewCase
        label="step 3 — awaiting resend"
        note="Already paid, delivery cleared by an edit. Same summary, no price, sends instead of charging."
      >
        <Deck initialStep={3} hasDocument hasRecipient isResend />
      </PreviewCase>

      <PreviewCase
        label="step 3 — locked while sending"
        note="Cards 1 and 2 refuse to open while a paid fax is in flight."
      >
        <Deck initialStep={3} hasDocument hasRecipient locked />
      </PreviewCase>
    </PreviewPage>
  )
}

function Deck({
  initialStep,
  hasDocument,
  hasRecipient,
  payment = null,
  paymentStart = { status: "idle" },
  isResend = false,
  locked = false,
}: {
  initialStep: FaxStep
  hasDocument: boolean
  hasRecipient: boolean
  payment?: FaxSessionPayment | null
  paymentStart?: PaymentStartState
  isResend?: boolean
  locked?: boolean
}) {
  const [activeStep, setActiveStep] = useLocalStep(initialStep)
  const [isPreviewCheckoutOpen, setIsPreviewCheckoutOpen] = useState(false)
  const previewPayment: FaxSessionPayment | null = isPreviewCheckoutOpen
    ? { status: "pending", checkoutUrl: "about:blank" }
    : payment

  return (
    <>
      <FlowCard
        step={1}
        activeStep={activeStep}
        title="המסמך לשליחה"
        summary={hasDocument ? DOCUMENT.originalName : "מסמך PDF"}
        icon={<FileText className="size-4" />}
        onOpen={setActiveStep}
        locked={locked}
      >
        <DocumentStep
          document={hasDocument ? DOCUMENT : null}
          file={null}
          storedDocument={hasDocument ? DOCUMENT : null}
          selection={{ status: "empty" }}
          upload={{ status: "idle" }}
          maxFileBytes={10 * 1024 * 1024}
          maxPages={10}
          onSelectFile={() => {}}
          onContinue={() => setActiveStep(2)}
        />
      </FlowCard>

      <FlowCard
        step={2}
        activeStep={activeStep}
        title="מספר הפקס"
        summary={hasRecipient ? "077-4448706" : "מספר הנמען"}
        icon={<Phone className="size-4" />}
        onOpen={setActiveStep}
        locked={locked}
      >
        <RecipientStep
          isActive={activeStep === 2}
          recipient={hasRecipient ? "077-4448706" : ""}
          save={{ status: "idle" }}
          onRecipientChange={() => {}}
          onBack={() => setActiveStep(1)}
          onContinue={() => setActiveStep(3)}
        />
      </FlowCard>

      <FlowCard
        step={3}
        activeStep={activeStep}
        growWithContent
        title={isResend ? "שליחה חוזרת" : "תשלום ושליחה"}
        summary={isResend ? "מוכן לשליחה" : formatFaxQuote(QUOTE)}
        icon={
          isResend ? (
            <Send className="size-4" />
          ) : (
            <CreditCard className="size-4" />
          )
        }
        onOpen={setActiveStep}
      >
        <PaymentStep
          fileSummary={DOCUMENT.originalName}
          recipientSummary="077-4448706"
          pageCount={DOCUMENT.pageCount}
          previewPdfUrl={PREVIEW_PDF_URL}
          previewCheckoutHtml={PREVIEW_CHECKOUT_HTML}
          payment={
            isResend ? { status: "paid", checkoutUrl: null } : previewPayment
          }
          paymentStart={paymentStart}
          quote={QUOTE}
          isResend={isResend}
          isSending={false}
          sendError={null}
          onBack={() => setActiveStep(2)}
          onStartPayment={() => setIsPreviewCheckoutOpen(true)}
          onSend={() => {}}
        />
      </FlowCard>
    </>
  )
}
