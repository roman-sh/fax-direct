"use client"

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
        label="step 3 — summary and Bit checkout"
        note="Summary stays visible beside or above checkout. Preview opens a public sample PDF, not a session document. The other-methods link shows its availability notice. The local QR stand-in makes no payment requests; PayMe's actual layout needs a real checkout."
      >
        <Deck
          initialStep={3}
          hasDocument
          hasRecipient
          payment={{
            status: "pending",
            checkoutUrl: "/dev/cards/bit-checkout",
          }}
        />
      </PreviewCase>

      <PreviewCase
        label="step 3 — payment initiated"
        note="The Workflow is creating the hosted checkout; this state survives refreshes."
      >
        <Deck
          initialStep={3}
          hasDocument
          hasRecipient
          payment={{ status: "initiated", checkoutUrl: null }}
        />
      </PreviewCase>

      <PreviewCase
        label="step 3 — payment failed"
        note="A failed sale shows an explicit retry action rather than reopening automatically."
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
        note="The local request failed before a server payment state arrived. Retry stays available without an automatic request loop."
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
          payment={
            isResend ? { status: "paid", checkoutUrl: null } : payment
          }
          paymentStart={paymentStart}
          quote={QUOTE}
          isResend={isResend}
          isSending={false}
          sendError={null}
          onBack={() => setActiveStep(2)}
          onStartPayment={() => {}}
          onSend={() => {}}
        />
      </FlowCard>
    </>
  )
}
