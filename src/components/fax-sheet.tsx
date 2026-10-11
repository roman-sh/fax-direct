"use client"

import { useEffect, useState, type ReactNode } from "react"
import { CircleAlert, CreditCard, FileText, Phone, Send } from "lucide-react"

import { DocumentStep } from "@/components/fax-flow/document-step"
import { FaxDeliveryStatusStep } from "@/components/fax-flow/fax-delivery-status-step"
import type { FaxUiLocale } from "@/components/fax-flow/fax-status-messages"
import {
  FLOW_STACK_CLASS,
  FlowCard,
  type FaxStep,
} from "@/components/fax-flow/flow-card"
import { PaymentStep } from "@/components/fax-flow/payment-step"
import { RecipientStep } from "@/components/fax-flow/recipient-step"
import { useDocumentSelection } from "@/components/fax-flow/use-document-selection"
import { useDocumentUpload } from "@/components/fax-flow/use-document-upload"
import { useFaxRetry } from "@/components/fax-flow/use-fax-retry"
import { useFaxSession } from "@/components/fax-flow/use-fax-session"
import { usePayment } from "@/components/fax-flow/use-payment"
import { useRecipientSave } from "@/components/fax-flow/use-recipient-save"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"
import { formatFaxQuote } from "@/lib/format-fax-quote"
import {
  DOCUMENT_STATUS,
  FAX_STATUS,
  PAYMENT_STATUS,
} from "@/shared/session/fax-session-status"
import type { FaxSessionData } from "@/shared/session/fax-session.types"

type FaxSheetProps = {
  locale: FaxUiLocale
  maxFileBytes: number
  maxPages: number
}

/** Restores the browser session before mounting the interactive fax flow. */
export function FaxSheet(props: FaxSheetProps) {
  const faxSession = useFaxSession()
  // Bumped when the cookie starts pointing at a different session, to remount
  // the flow below. The server state arrives empty on its own, but the local
  // state around it — the chosen file, the typed number, the open step — has
  // no such signal, and a fresh session showing the previous fax's document
  // would be worse than either.
  const [generation, setGeneration] = useState(0)
  const [isStartingNewFax, setIsStartingNewFax] = useState(false)

  async function handleStartNewFax() {
    setIsStartingNewFax(true)
    const started = await faxSession.startNew()
    setIsStartingNewFax(false)

    if (started) {
      setGeneration((current) => current + 1)
    }
  }

  if (faxSession.state.status === "loading") {
    return (
      <SessionStateCard>
        <Spinner className="size-7 text-brand" />
        <span>משחזרים את פרטי השליחה…</span>
      </SessionStateCard>
    )
  }

  if (faxSession.state.status === "error") {
    return (
      <SessionStateCard>
        <CircleAlert className="size-7 text-destructive" />
        <span>{faxSession.state.message}</span>
        <Button type="button" onClick={() => void faxSession.load()}>
          נסו שוב
        </Button>
      </SessionStateCard>
    )
  }

  return (
    <HydratedFaxFlow
      key={generation}
      {...props}
      session={faxSession.state.session}
      onSessionChange={faxSession.update}
      beat={faxSession.beat}
      isStartingNewFax={isStartingNewFax}
      onStartNewFax={() => void handleStartNewFax()}
    />
  )
}

/** Coordinates local input with the authoritative Durable Object session. */
function HydratedFaxFlow({
  locale,
  maxFileBytes,
  maxPages,
  session,
  onSessionChange,
  beat,
  isStartingNewFax,
  onStartNewFax,
}: FaxSheetProps & {
  session: FaxSessionData
  onSessionChange: (session: FaxSessionData) => void
  beat: number
  isStartingNewFax: boolean
  onStartNewFax: () => void
}) {
  const [activeStep, setActiveStep] = useState<FaxStep>(() =>
    getRestoredStep(session)
  )
  // Checking `fax` as well keeps restoration resilient if the payment field
  // ever disagrees with an existing fax record.
  const isDeliveryPhase =
    session.payment?.status === PAYMENT_STATUS.paid || session.fax !== null
  // A paid session with no delivery and a non-zero attempt count can only mean
  // the customer answered a failure by editing the document or the number,
  // which cleared it. The summary returns so they can review what changed and
  // send again; nothing is charged, because the session is already paid.
  const isAwaitingResend =
    session.payment?.status === PAYMENT_STATUS.paid &&
    session.fax === null &&
    session.deliveryAttempt > 0
  // A final failure reopens editing: the customer may replace the document or
  // the fax number before retrying within the same paid session.
  const isDeliveryLocked =
    isDeliveryPhase && session.fax?.status !== FAX_STATUS.FAILED
  const readyDocument =
    session.document?.status === DOCUMENT_STATUS.ready
      ? session.document
      : null
  const [isAwaitingDocument, setIsAwaitingDocument] = useState(false)

  // While the paid fax may not be edited the flow snaps to the delivery-status
  // card and stays there. Keying on the lock also pulls a tab that was editing
  // after a failure back to card 3 when a retry starts elsewhere.
  useEffect(() => {
    if (isDeliveryLocked) {
      setActiveStep(3)
    }
  }, [isDeliveryLocked])
  const [recipient, setRecipient] = useState(
    readyDocument ? (session.recipient?.displayValue ?? "") : ""
  )
  const documentUpload = useDocumentUpload()
  const payment = usePayment()
  const recipientSave = useRecipientSave()
  const faxRetry = useFaxRetry()
  const { file, selection, selectFile } = useDocumentSelection({
    maxFileBytes,
  })

  // Wait for this upload's HTTP acknowledgement before inspecting the session.
  // While a replacement is uploading, the session can still contain the old
  // document's `ready` state; it must not advance the new upload to card 2.
  // Preparation may already have finished over the socket by the time the
  // request returns, so inspect the latest status rather than requiring the UI
  // to have rendered the intermediate `processing` state.
  useEffect(() => {
    if (!isAwaitingDocument) {
      return
    }

    switch (session.document?.status) {
      case DOCUMENT_STATUS.ready:
        setIsAwaitingDocument(false)
        setActiveStep(2)
        break

      case DOCUMENT_STATUS.failed:
        setIsAwaitingDocument(false)
        break
    }
  }, [isAwaitingDocument, session.document?.status])

  const storedDocument = file ? null : readyDocument
  const fileSummary =
    file?.name ?? session.document?.originalName ?? "מסמך PDF"
  const recipientSummary =
    session.recipient?.displayValue ??
    (recipient.trim() || "מספר הנמען")
  const pageCount = file ? null : readyDocument?.pageCount ?? null

  // Local request state owns only the instant before the DO publishes payment.
  // Once a session payment arrives, WebSocket state becomes authoritative.
  useEffect(() => {
    if (session.payment) {
      payment.reset()
    }
  }, [session.payment, payment.reset])

  // Collapsed cards remain mounted, so checkout creation belongs to the real
  // flow, not PaymentStep. Open only a ready, unpaid summary with no saved
  // payment; restored pending checkouts are reused and failures need an
  // explicit retry rather than an automatic request loop.
  useEffect(() => {
    if (
      activeStep === 3 &&
      !isDeliveryPhase &&
      readyDocument &&
      session.recipient &&
      session.quote &&
      !session.payment &&
      payment.state.status === "idle"
    ) {
      void payment.start()
    }
  }, [
    activeStep,
    isDeliveryPhase,
    readyDocument,
    session.recipient,
    session.quote,
    session.payment,
    payment.state.status,
    payment.start,
  ])

  function handleFileSelection(nextFile: File | null) {
    setIsAwaitingDocument(false)
    documentUpload.reset()
    selectFile(nextFile)
  }

  async function handleDocumentContinue() {
    if (!file) {
      if (readyDocument) {
        setActiveStep(2)
      }

      return
    }

    if (selection.status !== "valid") {
      return
    }

    // An empty session has no WebSocket yet, so the accepted HTTP response
    // must publish `processing` locally and cause the socket to connect. When
    // replacing an existing document, the socket is already authoritative;
    // applying the earlier HTTP snapshot could overwrite a faster final event.
    const needsSessionBootstrap = session.document === null

    setIsAwaitingDocument(false)
    const updatedSession = await documentUpload.upload(file)

    if (!updatedSession) {
      setIsAwaitingDocument(false)
      return
    }

    if (needsSessionBootstrap) {
      onSessionChange(updatedSession)
    }

    if (updatedSession.document?.status === DOCUMENT_STATUS.ready) {
      setIsAwaitingDocument(false)
      setActiveStep(2)
    } else {
      setIsAwaitingDocument(true)
    }
  }

  function handleRecipientChange(nextRecipient: string) {
    recipientSave.reset()
    setRecipient(nextRecipient)
  }

  async function handleRecipientContinue() {
    // Passing through this card is not an edit. Saving an unchanged number
    // would retire a failed delivery that the customer has not answered,
    // discarding the failure they came back to read.
    if (
      session.recipient &&
      recipient.trim() === session.recipient.displayValue
    ) {
      setActiveStep(3)
      return
    }

    const updatedSession = await recipientSave.save(recipient)

    if (updatedSession) {
      onSessionChange(updatedSession)
      setActiveStep(3)
    }
  }

  async function handleStartPayment() {
    await payment.start()
  }

  async function handleFaxRetry() {
    const updatedSession = await faxRetry.retry()

    if (updatedSession) {
      onSessionChange(updatedSession)
    }
  }

  return (
    <section
      className="w-full max-w-6xl"
      aria-label="תצוגת תהליך שליחת פקס"
    >
      <div className={FLOW_STACK_CLASS}>
        <FlowCard
          step={1}
          activeStep={activeStep}
          title="המסמך לשליחה"
          summary={fileSummary}
          icon={<FileText className="size-4" />}
          onOpen={setActiveStep}
          locked={isDeliveryLocked}
        >
          <DocumentStep
            document={session.document}
            file={file}
            storedDocument={storedDocument}
            selection={selection}
            upload={documentUpload.state}
            maxFileBytes={maxFileBytes}
            maxPages={maxPages}
            onSelectFile={handleFileSelection}
            onContinue={handleDocumentContinue}
          />
        </FlowCard>

        <FlowCard
          step={2}
          activeStep={activeStep}
          title="מספר הפקס"
          summary={recipientSummary}
          icon={<Phone className="size-4" />}
          onOpen={setActiveStep}
          locked={isDeliveryLocked}
        >
          <RecipientStep
            isActive={activeStep === 2}
            recipient={recipient}
            save={recipientSave.state}
            onRecipientChange={handleRecipientChange}
            onBack={() => setActiveStep(1)}
            onContinue={handleRecipientContinue}
          />
        </FlowCard>

        <FlowCard
          step={3}
          activeStep={activeStep}
          growWithContent={!isDeliveryPhase || isAwaitingResend}
          title={
            isDeliveryPhase && !isAwaitingResend
              ? "סטטוס השליחה"
              : isAwaitingResend
                ? "שליחה חוזרת"
                : "תשלום ושליחה"
          }
          summary={
            isDeliveryPhase && !isAwaitingResend
              ? "סטטוס השליחה"
              : isAwaitingResend
                ? "מוכן לשליחה"
                : formatFaxQuote(session.quote)
          }
          icon={
            isDeliveryPhase ? (
              <Send className="size-4" />
            ) : (
              <CreditCard className="size-4" />
            )
          }
          onOpen={setActiveStep}
        >
          {isDeliveryPhase && !isAwaitingResend ? (
            <FaxDeliveryStatusStep
              fax={session.fax}
              fileSummary={readyDocument?.originalName ?? fileSummary}
              recipientSummary={
                session.recipient?.displayValue ?? recipientSummary
              }
              pageCount={readyDocument?.pageCount ?? pageCount}
              locale={locale}
              beat={beat}
              retryState={faxRetry.state}
              isStartingNewFax={isStartingNewFax}
              onRetry={() => void handleFaxRetry()}
              onStartNewFax={onStartNewFax}
              onEditNumber={() => setActiveStep(2)}
              onEditDocument={() => setActiveStep(1)}
            />
          ) : (
            <PaymentStep
              fileSummary={readyDocument?.originalName ?? fileSummary}
              recipientSummary={
                session.recipient?.displayValue ?? recipientSummary
              }
              pageCount={readyDocument?.pageCount ?? pageCount}
              payment={session.payment}
              paymentStart={payment.state}
              quote={session.quote}
              isResend={isAwaitingResend}
              isSending={faxRetry.state.status === "starting"}
              sendError={
                faxRetry.state.status === "error"
                  ? faxRetry.state.message
                  : null
              }
              onBack={() => setActiveStep(2)}
              onStartPayment={handleStartPayment}
              onSend={() => void handleFaxRetry()}
            />
          )}
        </FlowCard>
      </div>
    </section>
  )
}

function getRestoredStep(session: FaxSessionData): FaxStep {
  if (
    session.payment?.status === PAYMENT_STATUS.paid ||
    session.fax !== null
  ) {
    return 3
  }

  const hasReadyDocument =
    session.document?.status === DOCUMENT_STATUS.ready

  if (hasReadyDocument && session.recipient && session.quote) {
    return 3
  }

  return hasReadyDocument ? 2 : 1
}

function SessionStateCard({ children }: { children: ReactNode }) {
  return (
    <section
      className="w-full max-w-6xl"
      aria-label="טעינת תהליך שליחת פקס"
    >
      {/* Matching the stack's height keeps the page from resettling under the
          reader the moment the session arrives. */}
      <Card className="flex h-[37.5rem] items-center justify-center gap-4 text-muted-foreground min-[499px]:h-[31rem] lg:h-[27rem]">
        {children}
      </Card>
    </section>
  )
}
