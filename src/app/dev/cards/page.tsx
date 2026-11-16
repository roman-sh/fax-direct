"use client"

import { useEffect, useRef, useState } from "react"
import { CreditCard, FileText, Phone, Send } from "lucide-react"

import marketConfig from "../../../../config/market.il.json"
import { HeartbeatPreview } from "@/app/dev/heartbeat-preview"

import { PreviewCase, PreviewPage, useLocalStep } from "@/app/dev/_preview"
import { TransmissionPreview } from "@/app/dev/send-layout/transmission-preview"
import { DocumentStep } from "@/components/fax-flow/document-step"
import { DocumentSummary } from "@/components/fax-flow/document-summary"
import { EntryCard, EntryGuide, EntryMotion } from "@/components/fax-flow/entry-motion"
import { FaxDeliveryStatusStep } from "@/components/fax-flow/fax-delivery-status-step"
import { FaxFlowAnimation } from "@/components/fax-flow/fax-flow-animation"
import { FlowCard, type FaxStep } from "@/components/fax-flow/flow-card"
import { PaymentStep } from "@/components/fax-flow/payment-step"
import { PaymentCheckout } from "@/components/fax-flow/payment-checkout"
import { PaymentStatusMessage } from "@/components/fax-flow/payment-status-message"
import { RecipientForm, RecipientStep } from "@/components/fax-flow/recipient-step"
import { RecipientSummary } from "@/components/fax-flow/recipient-summary"
import { SendConfirmation } from "@/components/fax-flow/send-confirmation"
import { SendFirstStep } from "@/components/fax-flow/send-first-step"
import { SendLayoutDocument, type DocumentProgress } from "@/components/fax-flow/send-layout-fields"
import type { PaymentStartState } from "@/components/fax-flow/use-payment"
import { HowItWorks } from "@/components/how-it-works"
import ButtonLiquid from "@/components/shadcn-space/button/button-liquid"
import { Button } from "@/components/ui/button"
import { formatFaxQuote } from "@/lib/format-fax-quote"
import { validateIsraeliFaxNumber } from "@/shared/phone/validate-israeli-fax-number"
import { FAX_STATUS } from "@/shared/session/fax-session-status"
import {
  EMPTY_FAX_SESSION_DATA,
  type FaxSessionFax,
  type FaxSessionPayment,
  type FaxSessionQuote,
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

const PAID_PREVIEW_PAYMENT: FaxSessionPayment = {
  isPaid: true,
  multi: { status: "paid", checkoutUrl: "about:blank" },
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

const PREVIEW_MODAL_CHECKOUT_HTML = `<!doctype html>
<html lang="he" dir="rtl">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  html, body { margin: 0; height: 100%; }
  body { display: grid; place-items: center; background: white; color: #252018; font: 16px system-ui; }
  main { max-width: 28rem; padding: 24px; text-align: center; }
</style>
<main>
  <h1>עמוד התשלום של PayMe</h1>
  <p>כאן יוצג עמוד התשלום שמתקבל מהשרת.</p>
  <p>תצוגת הדגמה בלבד — לא ניתן לשלם.</p>
</main>
</html>`

/**
 * The three-card stack at each position in the flow. Every card is rendered,
 * so the collapsed strips can be judged alongside the open one — the part the
 * layout gets wrong when the breakpoint drops the stack entirely.
 */
export default function CardDeckPreview() {
  const [paymentButtonClicks, setPaymentButtonClicks] = useState(0)

  return (
    <PreviewPage
      title="Card stack"
      intro="Immediate upload comes first, followed by payment, confirmation, and delivery previews. All actions here are local simulations."
    >
      <UploadProgressPreview />
      <section id="fax-transmission" className="flex scroll-mt-6 flex-col gap-3">
        <h2 className="font-mono text-sm font-semibold">Fax transmission</h2>
        <TransmissionPreview
          document={DOCUMENT}
          failureDocument={{ ...DOCUMENT, originalName: "one_page.pdf", pageCount: 1 }}
          recipient={{ e164: "+97231234567", displayValue: "03-1234567" }}
          quote={QUOTE}
        />
      </section>
      <HeartbeatPreview />
      <section id="payment-thank-you" className="flex scroll-mt-6 flex-col gap-3">
        <h2 className="font-mono text-sm font-semibold">Payment thank-you modal</h2>
        <p className="text-sm text-muted-foreground"><a href="/dev/payment-thank-you" className="font-medium text-brand underline underline-offset-4">Open the standalone thank-you preview</a> to refine it without running checkout or changing payment flags.</p>
      </section>
      <section id="fax-animation" className="flex scroll-mt-6 flex-col gap-3">
        <h2 className="font-mono text-sm font-semibold">Animated fax walkthrough — first draft</h2>
        <p className="text-sm text-muted-foreground">The same initial card used on the homepage: upload on the left, animation on the right, and How it works below. Selecting a file removes the demo and upload area; the document stays on the right. Local simulation only—no fax or payment is created.</p>
        <UploadPreview showControls={false} />
      </section>
      <section id="document-upload" className="flex scroll-mt-6 flex-col gap-3">
        <h2 className="font-mono text-sm font-semibold">Immediate document upload</h2>
        <p className="text-sm text-muted-foreground">Local simulation only. Upload comes first on mobile. The animation and upload area disappear on selection; the wave loader and document appear on the right, followed by phone entry on the left. How it works always stays below. No file leaves this page.</p>
        <UploadPreview />
      </section>
      <section id="liquid-metal-payment" className="flex scroll-mt-6 flex-col gap-3">
        <div className="flex flex-wrap items-baseline gap-3 border-b border-border pb-2">
          <h2 className="font-mono text-sm font-semibold">Payment button — liquid metal</h2>
          <p className="text-sm text-muted-foreground">
            Hover or focus to speed up the border. Preview only — neither button opens checkout or creates a sale.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-6 rounded-2xl border border-border bg-card p-6">
          <Button type="button" size="lg" className="h-11 gap-2" onClick={() => setPaymentButtonClicks((count) => count + 1)}>
            <CreditCard aria-hidden="true" />
            לתשלום <bdi dir="ltr">{formatFaxQuote(QUOTE)}</bdi>
          </Button>
          <ButtonLiquid onClick={() => setPaymentButtonClicks((count) => count + 1)}>
            לתשלום <bdi dir="ltr">{formatFaxQuote(QUOTE)}</bdi>
          </ButtonLiquid>
          <ButtonLiquid disabled>
            לתשלום <bdi dir="ltr">{formatFaxQuote(QUOTE)}</bdi>
          </ButtonLiquid>
        </div>
        <p role="status" className="text-sm text-muted-foreground">
          {paymentButtonClicks > 0
            ? `Local preview clicks: ${paymentButtonClicks}. No payment request was made.`
            : "Previous button, liquid-metal button, and disabled state. Click to test locally."}
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline gap-3 border-b border-border pb-2">
          <h2 className="font-mono text-sm font-semibold">Payment messages</h2>
          <p className="text-sm text-muted-foreground">
            Preparation, return confirmation, and errors share the same white checkout surface. Static previews — no requests or redirects.
          </p>
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="h-96 overflow-hidden rounded-lg border border-border">
            <PaymentStatusMessage message="מכינים את התשלום…" />
          </div>
          <div className="h-96 overflow-hidden rounded-lg border border-border">
            <PaymentStatusMessage message="מאשרים את התשלום…" />
          </div>
          <div className="h-96 overflow-hidden rounded-lg border border-border">
            <PaymentStatusMessage message="לא הצלחנו לפתוח את התשלום. נסו שוב." isError>
              <Button type="button">נסו שוב</Button>
            </PaymentStatusMessage>
          </div>
        </div>
      </section>

      <PreviewCase
        label="delivered — paid stamp"
        note="A subtle שולם stamp sits beside the delivery title and wraps below it when space is limited. A paid session offers New fax instead of Pay."
      >
        <Deck
          initialStep={3}
          hasDocument
          hasRecipient
          sendFirst
          delivered
          payment={PAID_PREVIEW_PAYMENT}
        />
      </PreviewCase>

      <PreviewCase
        label="send first — summary and payment acknowledgment"
        note="Check the box and Send: acknowledgment switches to the status card before progress starts. Simulated delivery then reveals Pay, which opens the shared modal with inert checkout content. No fax, payment, or email API is called."
      >
        <Deck initialStep={3} hasDocument hasRecipient sendFirst />
      </PreviewCase>

      <PreviewCase
        label="delivered — payment modal"
        note="Pay shows a one-second preparation state, then an inert checkout. Close and reopen to reuse it. This preview never requests a real sale."
      >
        <Deck initialStep={3} hasDocument hasRecipient sendFirst delivered />
      </PreviewCase>

      <PreviewCase
        label="delivered — payment request fails"
        note="Pay opens the modal and shows a simulated error. Retry stays inside the modal; Close returns to the delivered fax."
      >
        <Deck initialStep={3} hasDocument hasRecipient sendFirst delivered paymentFails />
      </PreviewCase>

      <PreviewCase
        label="send first — submitting"
        note="Loading presentation only: the checkbox, Send, and Back actions are disabled."
      >
        <Deck initialStep={3} hasDocument hasRecipient sendFirst isSending />
      </PreviewCase>

      <PreviewCase
        label="send first — request failed"
        note="The request error appears beside the send action. The checkbox remains available; no provider or session is involved."
      >
        <Deck
          initialStep={3}
          hasDocument
          hasRecipient
          sendFirst
          sendError="לא הצלחנו להתחיל את השליחה. נסו שוב."
        />
      </PreviewCase>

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
          payment={{ isPaid: false, bit: { status: "pending", checkoutUrl: "about:blank" } }}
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
          payment={{ isPaid: false, bit: { status: "failed" } }}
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

const UPLOAD_PREVIEW_STATES: { label: string; progress?: DocumentProgress }[] = [
  { label: "Uploading", progress: { phase: "uploading", fraction: 0.55 } },
  { label: "Preparing", progress: { phase: "preparing" } },
  { label: "Ready", progress: { phase: "ready" } },
  { label: "Error", progress: undefined },
]

function UploadProgressPreview() {
  const [progress, setProgress] = useState<DocumentProgress | undefined>(UPLOAD_PREVIEW_STATES[0].progress)
  const [previewKey, setPreviewKey] = useState(0)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])

  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  function showState(nextProgress: DocumentProgress | undefined) {
    timers.current.forEach(clearTimeout)
    setPreviewKey((key) => key + 1)
    setProgress(nextProgress)
  }

  function replay() {
    showState({ phase: "uploading", fraction: 0 })
    timers.current = [
      ...[0.15, 0.35, 0.6, 0.8, 1].map((fraction, index) =>
        setTimeout(() => setProgress({ phase: "uploading", fraction }), 650 * (index + 1))
      ),
      setTimeout(() => setProgress({ phase: "preparing" }), 3800),
      setTimeout(() => setProgress({ phase: "ready" }), 9700),
    ]
  }

  const hasError = progress === undefined
  const isReady = progress?.phase === "ready"

  return (
    <section id="upload-progress" className="flex scroll-mt-6 flex-col gap-3">
      <h2 className="font-mono text-sm font-semibold">Upload progress</h2>
      <div className="flex flex-wrap gap-2" dir="ltr">
        <Button type="button" size="sm" onClick={replay}>Replay</Button>
        {UPLOAD_PREVIEW_STATES.map(({ label, progress: nextProgress }) => (
          <Button
            key={label}
            type="button"
            size="sm"
            variant="outline"
            aria-pressed={progress?.phase === nextProgress?.phase}
            onClick={() => showState(nextProgress)}
          >
            {label}
          </Button>
        ))}
      </div>
      <div className="w-full max-w-[700px]" dir="rtl">
        <SendLayoutDocument
          key={previewKey}
          document={{
            name: "מסמך לדוגמה - fax-document-2026-11-16.pdf",
            size: DOCUMENT.sizeBytes,
            pageCount: isReady ? DOCUMENT.pageCount : undefined,
          }}
          maxFileBytes={marketConfig.fax.maxFileBytes}
          maxPages={marketConfig.fax.maxPages}
          uploadProgress={progress}
          message={hasError ? "לא הצלחנו להעלות את המסמך. נסו שוב." : undefined}
          hasError={hasError}
          onFileSelect={replay}
          onRetry={hasError ? replay : undefined}
          preview={isReady && (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-background/35 p-4 text-sm text-muted-foreground">
              <FileText aria-hidden="true" className="size-5 text-brand" />
              תצוגה מקדימה של המסמך
            </div>
          )}
        />
      </div>
    </section>
  )
}

function UploadPreview({ showControls = true }: { showControls?: boolean }) {
  const attempt = useRef(0)
  const [phase, setPhase] = useState<"empty" | "uploading" | "processing" | "ready" | "error">("empty")
  const [isConfirming, setIsConfirming] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [recipient, setRecipient] = useState("")
  const [isSending, setIsSending] = useState(false)
  const [isAccepted, setIsAccepted] = useState(false)
  const [fax, setFax] = useState<FaxSessionFax | null>(null)
  const [payment, setPayment] = useState(EMPTY_FAX_SESSION_DATA.payment)
  const [paymentStart, setPaymentStart] = useState<PaymentStartState>({ status: "idle" })
  useEffect(() => () => { attempt.current++ }, [])
  const document = file ? { ...DOCUMENT, originalName: file.name, sizeBytes: file.size } : DOCUMENT
  const busy = phase === "uploading" || phase === "processing"
  const numberValidation = validateIsraeliFaxNumber(recipient)
  const savedRecipient = {
    displayValue: recipient,
    e164: numberValidation.ok ? numberValidation.normalized : recipient,
  }

  async function simulateSelection(nextFile: File | null) {
    if (!nextFile || busy) return
    const generation = ++attempt.current
    setFile(nextFile)
    setPhase("uploading")
    await new Promise((resolve) => setTimeout(resolve, 1000))
    if (generation !== attempt.current) return
    setPhase("processing")
    await new Promise((resolve) => setTimeout(resolve, 1000))
    if (generation !== attempt.current) return
    setPhase("ready")
  }

  function resetDelivery() {
    setIsSending(false)
    setIsAccepted(false)
    setFax(null)
    setPayment(EMPTY_FAX_SESSION_DATA.payment)
    setPaymentStart({ status: "idle" })
  }

  async function simulateSend() {
    if (isSending) return
    const generation = ++attempt.current
    setIsSending(true)
    await new Promise((resolve) => setTimeout(resolve, 1000))
    if (generation !== attempt.current) return
    setIsSending(false)
    setIsAccepted(true)
    setFax(null)
    const snapshots: FaxSessionFax[] = [
      { status: FAX_STATUS.QUEUED, pagesSent: 0, pagesSubmitted: 2, error: null },
      { status: FAX_STATUS.SENDING, pagesSent: 0, pagesSubmitted: 2, error: null },
      { status: FAX_STATUS.SENDING, pagesSent: 1, pagesSubmitted: 2, error: null },
      { status: FAX_STATUS.FINALIZING, pagesSent: 2, pagesSubmitted: 2, error: null },
      { status: FAX_STATUS.DELIVERED, pagesSent: 2, pagesSubmitted: 2, error: null },
    ]
    for (const snapshot of snapshots) {
      await new Promise((resolve) => setTimeout(resolve, 2000))
      if (generation !== attempt.current) return
      setFax(snapshot)
    }
  }

  async function simulatePayment() {
    const generation = attempt.current
    setPaymentStart({ status: "starting" })
    await new Promise((resolve) => setTimeout(resolve, 1000))
    if (generation !== attempt.current) return
    setPayment({ isPaid: false, multi: { status: "pending", checkoutUrl: "about:blank" } })
    setPaymentStart({ status: "idle" })
  }

  function editDelivery(clearRecipient = false) {
    attempt.current++
    resetDelivery()
    setIsConfirming(false)
    if (clearRecipient) setRecipient("")
  }

  return <EntryMotion>
    {showControls ? <><div className="flex flex-wrap gap-2">
      {(["empty", "uploading", "processing", "ready", "confirmation", "error", "starting", "sending", "failed", "delivered", "paid"] as const).map((state) =>
        <Button key={state} type="button" size="sm" variant="outline" onClick={() => {
          attempt.current++
          resetDelivery()
          const delivery = ["starting", "sending", "failed", "delivered", "paid"].includes(state)
          setFile(state === "empty" ? null : new File(["Preview only"], DOCUMENT.originalName))
          setPhase(state === "confirmation" || delivery ? "ready" : state as typeof phase)
          setIsConfirming(state === "confirmation" || delivery)
          setRecipient(state === "confirmation" || delivery ? "03-1234567" : "")
          if (delivery) {
            setIsAccepted(true)
            setFax(state === "starting" ? null : state === "failed"
              ? { status: FAX_STATUS.FAILED, pagesSent: 0, pagesSubmitted: 2, error: "BUSY" }
              : { status: state === "sending" ? FAX_STATUS.SENDING : FAX_STATUS.DELIVERED, pagesSent: state === "sending" ? 1 : 2, pagesSubmitted: 2, error: null })
            if (state === "paid") setPayment(PAID_PREVIEW_PAYMENT)
          }
        }}>{state}</Button>
      )}
    </div>
    <p className="text-sm text-muted-foreground">The sample always reports two pages. A valid phone confirms after 1.5 seconds without typing, on leaving the field, or with Enter. Edit clears and focuses the input; there is no confirmation button. Send simulates acknowledgment, then delivery updates; summaries shrink to the right third and status fills the left. Fax, checkout and email actions are local simulations only.</p></> : null}
    <EntryCard layout className="min-h-[27rem] gap-0 py-0 shadow-xl shadow-foreground/5">
        {isAccepted ? <FaxDeliveryStatusStep
          key={attempt.current}
          fax={fax} fileSummary={document.originalName} recipientSummary={recipient}
          summaries={{ document: <DocumentSummary document={document} readOnly />, recipient: <RecipientSummary recipient={savedRecipient} /> }}
          pageCount={document.pageCount} locale="he-IL" beat={0}
          retryState={{ status: isSending ? "starting" : "idle" }} isStartingNewFax={false}
          onRetry={() => void simulateSend()}
          onEditNumber={() => editDelivery(true)} onEditDocument={() => editDelivery()}
          onStartNewFax={() => { attempt.current++; resetDelivery(); setPhase("empty"); setFile(null); setRecipient(""); setIsConfirming(false) }}
          onSendConfirmation={async () => { await new Promise((resolve) => setTimeout(resolve, 500)) }}
          isPaid={payment.isPaid}
          paymentAction={!payment.isPaid ? <PaymentCheckout payment={payment} quote={QUOTE}
            paymentStart={paymentStart} onStartPayment={simulatePayment} previewCheckoutHtml={PREVIEW_MODAL_CHECKOUT_HTML} /> : undefined}
        /> : <DocumentStep
          document={phase === "processing" ? { ...document, status: "processing" } : phase === "ready" ? document : null}
          file={phase === "empty" ? null : file}
          storedDocument={phase === "ready" ? document : null}
          selection={{ status: file ? "valid" : "empty" }}
          upload={phase === "uploading" ? { status: "uploading", fraction: 0 } : phase === "error" ? { status: "error", message: "לא הצלחנו להעלות את המסמך. נסו שוב." } : { status: "idle" }}
          maxFileBytes={marketConfig.fax.maxFileBytes} maxPages={marketConfig.fax.maxPages}
          previewPdfUrl={PREVIEW_PDF_URL}
          introPreview={phase === "empty" ? <FaxFlowAnimation quote={QUOTE} /> : undefined}
          isLocked={isSending}
          recipientForm={phase === "ready" && !isConfirming ? (
            <RecipientForm compact isActive recipient={recipient} save={{ status: "idle" }}
              onRecipientChange={setRecipient} onContinue={() => setIsConfirming(true)} />
          ) : undefined}
          recipientSummary={isConfirming ? (
            <RecipientSummary recipient={savedRecipient} disabled={isSending || phase !== "ready"} onEdit={() => { setRecipient(""); setIsConfirming(false) }} />
          ) : undefined}
          confirmation={phase === "ready" && isConfirming ? (
            <SendConfirmation key={`${document.originalName}:${document.sizeBytes}:${recipient}`} quote={QUOTE} isSending={isSending} sendError={null} onSend={() => void simulateSend()} />
          ) : undefined}
          onSelectFile={(selected) => void simulateSelection(selected)}
          onContinue={() => { if (phase === "error") void simulateSelection(file) }}
        />}
    </EntryCard>
    <EntryGuide data-guide-position="below">
      <HowItWorks price={QUOTE} />
    </EntryGuide>
  </EntryMotion>
}

function Deck({
  initialStep,
  hasDocument,
  hasRecipient,
  payment = EMPTY_FAX_SESSION_DATA.payment,
  paymentStart = { status: "idle" },
  isResend = false,
  locked = false,
  sendFirst = false,
  isSending = false,
  sendError = null,
  delivered = false,
  paymentFails = false,
}: {
  initialStep: FaxStep
  hasDocument: boolean
  hasRecipient: boolean
  payment?: FaxSessionPayment
  paymentStart?: PaymentStartState
  isResend?: boolean
  locked?: boolean
  sendFirst?: boolean
  isSending?: boolean
  sendError?: string | null
  delivered?: boolean
  paymentFails?: boolean
}) {
  const [activeStep, setActiveStep] = useLocalStep(initialStep)
  const [previewPayment, setPreviewPayment] = useState(payment)
  const [previewPaymentStart, setPreviewPaymentStart] = useState(paymentStart)
  const [isPreviewSending, setIsPreviewSending] = useState(false)
  const [previewSendError, setPreviewSendError] = useState(sendError)
  const [isPreviewAccepted, setIsPreviewAccepted] = useState(delivered)
  const [previewFax, setPreviewFax] = useState<FaxSessionFax | null>(delivered
    ? { status: FAX_STATUS.DELIVERED, pagesSent: 2, pagesSubmitted: 2, error: null }
    : null)
  const isPreviewDelivery = sendFirst && isPreviewAccepted

  // Acknowledgment changes the card before the first simulated provider update.
  // These snapshots drive the same status component as the live session socket.
  async function previewSend() {
    setPreviewSendError(null)
    setIsPreviewSending(true)
    await new Promise((resolve) => setTimeout(resolve, 1_000))
    setIsPreviewAccepted(true)
    setIsPreviewSending(false)

    const snapshots: FaxSessionFax[] = [
      { status: FAX_STATUS.QUEUED, pagesSent: 0, pagesSubmitted: 2, error: null },
      { status: FAX_STATUS.SENDING, pagesSent: 0, pagesSubmitted: 2, error: null },
      { status: FAX_STATUS.SENDING, pagesSent: 1, pagesSubmitted: 2, error: null },
      { status: FAX_STATUS.DELIVERED, pagesSent: 2, pagesSubmitted: 2, error: null },
    ]
    for (const snapshot of snapshots) {
      await new Promise((resolve) => setTimeout(resolve, 1_500))
      setPreviewFax(snapshot)
    }
  }
  async function previewStartPayment() {
    if (previewPayment.multi?.status === "pending") return

    setPreviewPaymentStart({ status: "starting" })
    await new Promise((resolve) => setTimeout(resolve, 1_000))
    if (paymentFails) {
      setPreviewPaymentStart({ status: "error", message: "לא הצלחנו לפתוח את התשלום. נסו שוב." })
      return
    }
    setPreviewPayment({ isPaid: false, multi: { status: "pending", checkoutUrl: "about:blank" } })
    setPreviewPaymentStart({ status: "idle" })
  }

  return (
    <EntryMotion>
      <FlowCard
        step={1}
        activeStep={activeStep}
        title="המסמך לשליחה"
        summary={hasDocument ? DOCUMENT.originalName : "מסמך PDF"}
        icon={<FileText className="size-4" />}
        onOpen={setActiveStep}
        locked={locked || isSending || isPreviewSending || isPreviewDelivery}
        growWithContent
      >
        <DocumentStep
          document={hasDocument ? DOCUMENT : null}
          file={null}
          storedDocument={hasDocument ? DOCUMENT : null}
          selection={{ status: "empty" }}
          upload={{ status: "idle" }}
          maxFileBytes={marketConfig.fax.maxFileBytes}
          maxPages={marketConfig.fax.maxPages}
          previewPdfUrl={PREVIEW_PDF_URL}
          introPreview={!hasDocument ? <FaxFlowAnimation quote={QUOTE} /> : undefined}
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
        locked={locked || isSending || isPreviewSending || isPreviewDelivery}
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
        growWithContent={!isPreviewDelivery}
        title={isPreviewDelivery ? "סטטוס השליחה" : sendFirst ? "אישור ושליחה" : isResend ? "שליחה חוזרת" : "תשלום ושליחה"}
        summary={isResend ? "מוכן לשליחה" : formatFaxQuote(QUOTE)}
        icon={
          sendFirst || isResend ? (
            <Send className="size-4" />
          ) : (
            <CreditCard className="size-4" />
          )
        }
        onOpen={setActiveStep}
      >
        {isPreviewDelivery ? (
          <FaxDeliveryStatusStep
            fax={previewFax}
            fileSummary={DOCUMENT.originalName}
            recipientSummary="077-4448706"
            pageCount={DOCUMENT.pageCount}
            locale="he-IL"
            beat={0}
            retryState={{ status: "idle" }}
            isStartingNewFax={false}
            onRetry={() => {}}
            onEditNumber={() => setActiveStep(2)}
            onEditDocument={() => setActiveStep(1)}
            onStartNewFax={() => {
              setIsPreviewAccepted(false)
              setPreviewFax(null)
              setPreviewPayment(EMPTY_FAX_SESSION_DATA.payment)
              setPreviewPaymentStart({ status: "idle" })
              setActiveStep(1)
            }}
            onSendConfirmation={async () => {
              await new Promise((resolve) => setTimeout(resolve, 1_000))
            }}
            isPaid={previewPayment.isPaid}
            paymentAction={!previewPayment.isPaid ? (
              <PaymentCheckout
                payment={previewPayment}
                quote={QUOTE}
                paymentStart={previewPaymentStart}
                onStartPayment={previewStartPayment}
                previewCheckoutHtml={PREVIEW_MODAL_CHECKOUT_HTML}
              />
            ) : undefined}
          />
        ) : sendFirst ? (
          <SendFirstStep
            fileSummary={DOCUMENT.originalName}
            recipientSummary="077-4448706"
            pageCount={DOCUMENT.pageCount}
            previewPdfUrl={PREVIEW_PDF_URL}
            quote={QUOTE}
            isSending={isSending || isPreviewSending}
            sendError={previewSendError}
            onBack={() => setActiveStep(2)}
            onSend={() => void previewSend()}
          />
        ) : (
          <PaymentStep
            fileSummary={DOCUMENT.originalName}
            recipientSummary="077-4448706"
            pageCount={DOCUMENT.pageCount}
            previewPdfUrl={PREVIEW_PDF_URL}
            previewCheckoutHtml={PREVIEW_CHECKOUT_HTML}
            payment={isResend ? PAID_PREVIEW_PAYMENT : previewPayment}
            paymentStart={previewPaymentStart}
            quote={QUOTE}
            isResend={isResend}
            isSending={false}
            sendError={null}
            onBack={() => setActiveStep(2)}
            onStartPayment={() => setPreviewPayment({
              isPaid: false,
              bit: { status: "pending", checkoutUrl: "about:blank" },
            })}
            onSend={() => {}}
          />
        )}
      </FlowCard>
    </EntryMotion>
  )
}
