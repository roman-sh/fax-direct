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
      onDocumentUploaded={faxSession.acceptDocumentUpload}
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
  onDocumentUploaded,
  beat,
  isStartingNewFax,
  onStartNewFax,
}: FaxSheetProps & {
  session: FaxSessionData
  onSessionChange: (session: FaxSessionData) => void
  onDocumentUploaded: (session: FaxSessionData) => void
  beat: number
  isStartingNewFax: boolean
  onStartNewFax: () => void
}) {
  const [activeStep, setActiveStep] = useState<FaxStep>(() =>
    getRestoredStep(session)
  )
  // A fresh payment starts delivery automatically, not a manual resend.
  // Editing a failed fax opens a resend review even after saving new inputs
  // clears that failure. Restore that review for a paid session with no fax.
  const [isEditingFailedFax, setIsEditingFailedFax] = useState(
    session.payment?.status === PAYMENT_STATUS.paid && session.fax === null
  )
  // Checking `fax` as well keeps restoration resilient if the payment field
  // ever disagrees with an existing fax record.
  const isDeliveryPhase =
    session.payment?.status === PAYMENT_STATUS.paid || session.fax !== null
  // Only the failed-fax editing flow needs a manual send after payment.
  const isAwaitingResend =
    session.payment?.status === PAYMENT_STATUS.paid &&
    session.fax === null &&
    isEditingFailedFax
  // A final failure reopens editing. Keep it open while a replacement is being
  // validated, even after accepting it clears the failed delivery record.
  const isDeliveryLocked =
    isDeliveryPhase &&
    !isAwaitingResend &&
    session.fax?.status !== FAX_STATUS.FAILED
  const [isAwaitingDocument, setIsAwaitingDocument] = useState(false)
  const [hasUnsubmittedDocument, setHasUnsubmittedDocument] = useState(false)
  // Selecting a replacement invalidates all document-derived UI immediately.
  // The saved session remains untouched until the server accepts the upload.
  const displayedDocument = hasUnsubmittedDocument ? null : session.document
  const readyDocument =
    displayedDocument?.status === DOCUMENT_STATUS.ready
      ? displayedDocument
      : null
  const quote = readyDocument ? session.quote : null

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
  const payment = usePayment(session.payment)
  const isCreatingCheckout =
    payment.state.status === "starting" ||
    session.payment?.status === PAYMENT_STATUS.initiated
  const recipientSave = useRecipientSave()
  const faxRetry = useFaxRetry(session.fax)
  const { file, selection, selectFile } = useDocumentSelection({
    maxFileBytes,
  })

  // The accepted upload replaces the local snapshot and reconnects the socket.
  // Only that refreshed stream may complete this upload, never the old document.
  useEffect(() => {
    if (!isAwaitingDocument) {
      return
    }

    switch (displayedDocument?.status) {
      case DOCUMENT_STATUS.ready:
        setIsAwaitingDocument(false)
        setActiveStep(2)
        break

      case DOCUMENT_STATUS.failed:
        setIsAwaitingDocument(false)
        break
    }
  }, [isAwaitingDocument, displayedDocument?.status])

  const storedDocument = file ? null : readyDocument
  const fileSummary =
    file?.name ?? session.document?.originalName ?? "מסמך PDF"
  const recipientSummary =
    session.recipient?.displayValue ??
    (recipient.trim() || "מספר הנמען")
  const pageCount = readyDocument?.pageCount ?? null

  function handleFileSelection(nextFile: File | null) {
    if (isDeliveryLocked || isCreatingCheckout) {
      return
    }

    setActiveStep(1)
    setIsAwaitingDocument(false)
    setHasUnsubmittedDocument(nextFile !== null)
    documentUpload.reset()
    selectFile(nextFile)
  }

  function handleOpenStep(step: FaxStep) {
    if ((isDeliveryLocked || isCreatingCheckout) && step !== 3) {
      return
    }

    if (step !== 1 && !readyDocument && !isDeliveryLocked) {
      return
    }

    if (step !== 3 && session.fax?.status === FAX_STATUS.FAILED) {
      setIsEditingFailedFax(true)
    }

    setActiveStep(step)
  }

  async function handleDocumentContinue() {
    if (isDeliveryLocked) {
      return
    }

    // Back/Continue reuses the document unless a file was explicitly selected.
    if (!hasUnsubmittedDocument && readyDocument) {
      setActiveStep(2)
      return
    }

    if (!file) return

    if (
      selection.status !== "valid" ||
      documentUpload.state.status === "uploading"
    ) {
      return
    }

    setHasUnsubmittedDocument(true)
    setIsAwaitingDocument(false)
    const updatedSession = await documentUpload.upload(file)

    if (!updatedSession) {
      setIsAwaitingDocument(false)
      return
    }

    setHasUnsubmittedDocument(false)

    onDocumentUploaded(updatedSession)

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
    if (!readyDocument) {
      return
    }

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
    if (!readyDocument || !quote || isDeliveryPhase) {
      return
    }

    await payment.start()
  }

  async function handleFaxRetry() {
    if (!readyDocument) {
      return
    }

    await faxRetry.retry()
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
          onOpen={handleOpenStep}
          locked={isDeliveryLocked || isCreatingCheckout}
        >
          <DocumentStep
            document={displayedDocument}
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
          onOpen={handleOpenStep}
          locked={isDeliveryLocked || isCreatingCheckout}
        >
          <RecipientStep
            isActive={activeStep === 2}
            recipient={recipient}
            save={recipientSave.state}
            onRecipientChange={handleRecipientChange}
            onBack={() => handleOpenStep(1)}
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
                : formatFaxQuote(quote)
          }
          icon={
            isDeliveryPhase ? (
              <Send className="size-4" />
            ) : (
              <CreditCard className="size-4" />
            )
          }
          onOpen={handleOpenStep}
        >
          {isDeliveryPhase && !isAwaitingResend ? (
            <FaxDeliveryStatusStep
              fax={session.fax}
              fileSummary={readyDocument?.originalName ?? fileSummary}
              recipientSummary={
                session.recipient?.displayValue ?? recipientSummary
              }
              pageCount={pageCount}
              locale={locale}
              beat={beat}
              retryState={faxRetry.state}
              isStartingNewFax={isStartingNewFax}
              onRetry={() => void handleFaxRetry()}
              onStartNewFax={onStartNewFax}
              onEditNumber={() => handleOpenStep(2)}
              onEditDocument={() => handleOpenStep(1)}
            />
          ) : (
            <PaymentStep
              fileSummary={readyDocument?.originalName ?? fileSummary}
              recipientSummary={
                session.recipient?.displayValue ?? recipientSummary
              }
              pageCount={pageCount}
              payment={session.payment}
              paymentStart={payment.state}
              quote={quote}
              isResend={isAwaitingResend}
              isSending={faxRetry.state.status === "starting"}
              sendError={
                faxRetry.state.status === "error"
                  ? faxRetry.state.message
                  : null
              }
              onBack={() => handleOpenStep(2)}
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
