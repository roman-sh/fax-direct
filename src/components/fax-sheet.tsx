"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { CircleAlert } from "lucide-react"

import { DocumentStep } from "@/components/fax-flow/document-step"
import { DocumentSummary } from "@/components/fax-flow/document-summary"
import { EntryCard, EntryGuide, EntryMotion } from "@/components/fax-flow/entry-motion"
import { FaxDeliveryStatusStep } from "@/components/fax-flow/fax-delivery-status-step"
import { FaxFlowAnimation } from "@/components/fax-flow/fax-flow-animation"
import type { FaxUiLocale } from "@/components/fax-flow/fax-status-messages"
import type { FaxStep } from "@/components/fax-flow/flow-card"
import { PaymentCheckout } from "@/components/fax-flow/payment-checkout"
import { PaymentThankYouDialog } from "@/components/fax-flow/payment-thank-you-dialog"
import { RecipientForm } from "@/components/fax-flow/recipient-step"
import { RecipientSummary } from "@/components/fax-flow/recipient-summary"
import { SendConfirmation } from "@/components/fax-flow/send-confirmation"
import { useDocumentSelection } from "@/components/fax-flow/use-document-selection"
import { useDocumentUpload } from "@/components/fax-flow/use-document-upload"
import { useFaxRetry } from "@/components/fax-flow/use-fax-retry"
import { useFaxSend } from "@/components/fax-flow/use-fax-send"
import { useFaxSession } from "@/components/fax-flow/use-fax-session"
import { usePaymentThankYou } from "@/components/fax-flow/use-payment-thank-you"
import { useRecipientSave } from "@/components/fax-flow/use-recipient-save"
import { resetZeroPageDelay } from "@/components/fax-flow/zero-page-delay-storage"
import { HowItWorks } from "@/components/how-it-works"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { validateIsraeliFaxNumber } from "@/shared/phone/validate-israeli-fax-number"
import {
  DOCUMENT_STATUS,
  FAX_STATUS,
  PAYMENT_STATUS,
} from "@/shared/session/fax-session-status"
import type { FaxSessionData, FaxSessionQuote } from "@/shared/session/fax-session.types"

type FaxSheetProps = {
  locale: FaxUiLocale
  maxFileBytes: number
  maxPages: number
  price: FaxSessionQuote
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
      resetZeroPageDelay()
      setGeneration((current) => current + 1)
    }
  }

  if (faxSession.state.status === "loading") {
    return (
      <EntryMotion>
      <section className="flex w-full max-w-6xl flex-col gap-4" aria-label="טעינת תהליך שליחת פקס">
        <EntryCard layout className="min-h-[27rem] gap-0 py-0 shadow-xl shadow-foreground/5">
          <DocumentStep
            document={null}
            storedDocument={null}
            file={null}
            selection={{ status: "empty" }}
            upload={{ status: "idle" }}
            maxFileBytes={props.maxFileBytes}
            maxPages={props.maxPages}
            introPreview={<FaxFlowAnimation quote={props.price} />}
            isRestoring
            onSelectFile={() => {}}
            onContinue={() => {}}
          />
        </EntryCard>
        <EntryGuide data-guide-position="below">
          <HowItWorks price={props.price} anchorId="pricing" />
        </EntryGuide>
      </section>
      </EntryMotion>
    )
  }

  if (faxSession.state.status === "error") {
    return (
      <div className="flex w-full max-w-6xl flex-col gap-4">
        <SessionStateCard>
          <CircleAlert className="size-7 text-destructive" />
          <span>{faxSession.state.message}</span>
          <Button type="button" onClick={() => void faxSession.load()}>
            נסו שוב
          </Button>
        </SessionStateCard>
        <HowItWorks price={props.price} anchorId="pricing" />
      </div>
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
  price,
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
  const paymentThankYou = usePaymentThankYou(session.document?.objectKey ?? null, session.payment?.status ?? null)
  // Document, recipient and confirmation share one mounted entry card.
  // Only an acknowledged Send switches to the existing transmission view.
  const [activeStep, setActiveStep] = useState<FaxStep>(() =>
    getRestoredStep(session)
  )
  // Editing a failed fax opens a resend review even after saving new inputs
  // clears that failure. A paid session with no fax restores its resend review.
  const [isEditingFailedFax, setIsEditingFailedFax] = useState(
    session.payment?.status === PAYMENT_STATUS.paid && session.fax === null
  )
  const faxSend = useFaxSend()
  const faxRetry = useFaxRetry(session.fax)
  const isSubmitting =
    faxSend.state.status === "starting" || faxRetry.state.status === "starting"
  // HTTP acknowledgment switches to the existing status card before the first
  // fax snapshot arrives. A restored browser uses the DO's fax state instead.
  const [isDeliveryRequested, setIsDeliveryRequested] = useState(false)
  const isDeliveryPhase = isDeliveryRequested || session.fax !== null
  // An unpaid failed fax can be edited and retried just like a paid one.
  const isAwaitingResend =
    isEditingFailedFax &&
    (session.fax === null || session.fax.status === FAX_STATUS.FAILED)
  const sendState = isAwaitingResend ? faxRetry.state : faxSend.state
  // A final failure reopens editing. Keep it open while a replacement is being
  // validated, even after accepting it clears the failed delivery record.
  const isDeliveryLocked =
    isDeliveryPhase &&
    !isAwaitingResend &&
    session.fax?.status !== FAX_STATUS.FAILED
  const [isAwaitingDocument, setIsAwaitingDocument] = useState(
    session.document?.status === DOCUMENT_STATUS.processing
  )
  // Covers the gap before React commits state, including two drops in one tick.
  // Keep replacement locked through server-side preparation as well as upload.
  const documentRequestPending = useRef(false)
  const recipientRequestPending = useRef(false)
  const sendRequestPending = useRef(false)
  const [hasUnsubmittedDocument, setHasUnsubmittedDocument] = useState(false)
  // Selecting a replacement invalidates all document-derived UI immediately.
  // The saved session remains untouched until the server accepts the upload.
  const displayedDocument = hasUnsubmittedDocument ? null : session.document
  const readyDocument =
    displayedDocument?.status === DOCUMENT_STATUS.ready
      ? displayedDocument
      : null
  const quote = readyDocument ? session.quote : null

  // While an active fax may not be edited the flow snaps to the delivery-status
  // card and stays there. Keying on the lock also pulls a tab that was editing
  // after a failure back to card 3 when a retry starts elsewhere.
  useEffect(() => {
    if (isDeliveryLocked) {
      setActiveStep(3)
    }
  }, [isDeliveryLocked])
  const [recipient, setRecipient] = useState(
    session.recipient?.displayValue ?? ""
  )
  const documentUpload = useDocumentUpload()
  const recipientSave = useRecipientSave()
  const { file, selection, selectFile } = useDocumentSelection({
    maxFileBytes,
  })
  // Replacing a document does not erase the saved phone or turn an unsaved
  // phone edit into an approved recipient. Only matching saved details skip entry.
  const recipientValidation = validateIsraeliFaxNumber(recipient)
  const hasSavedRecipient = session.recipient !== null && recipientValidation.ok &&
    recipientValidation.normalized === session.recipient.e164

  // The accepted upload replaces the local snapshot and reconnects the socket.
  // Only that refreshed stream may complete this upload, never the old document.
  useEffect(() => {
    if (!isAwaitingDocument) {
      return
    }

    switch (displayedDocument?.status) {
      case DOCUMENT_STATUS.ready:
        documentRequestPending.current = false
        setIsAwaitingDocument(false)
        setActiveStep(hasSavedRecipient ? 3 : 2)
        break

      case DOCUMENT_STATUS.failed:
        documentRequestPending.current = false
        setIsAwaitingDocument(false)
        break
    }
  }, [isAwaitingDocument, displayedDocument?.status, hasSavedRecipient])

  const storedDocument = file ? null : readyDocument
  const fileSummary =
    file?.name ?? session.document?.originalName ?? "מסמך PDF"
  const recipientSummary =
    session.recipient?.displayValue ??
    (recipient.trim() || "מספר הנמען")
  const pageCount = readyDocument?.pageCount ?? null
  const hasStarted = file !== null || session.document !== null || activeStep === 3
  const isShowingDelivery = activeStep === 3 && isDeliveryPhase && !isAwaitingResend
  const isPaid = session.payment?.status === PAYMENT_STATUS.paid
  const canReview = !isShowingDelivery && activeStep === 3 &&
    readyDocument !== null && session.recipient !== null && (quote !== null || isPaid)
  const reviewAllowed = useRef(canReview)
  reviewAllowed.current = canReview
  // Price changes invalidate acknowledgment too; ordinary identical WebSocket
  // snapshots must not clear a checkbox the customer has just checked.
  const confirmationKey = JSON.stringify([
    readyDocument?.objectKey, readyDocument?.originalName, readyDocument?.sizeBytes,
    readyDocument?.pageCount, session.recipient?.e164,
    quote?.amount, quote?.currency, isPaid,
  ])

  function handleFileSelection(nextFile: File | null) {
    if (
      !nextFile ||
      isDeliveryLocked ||
      isSubmitting ||
      sendRequestPending.current ||
      recipientRequestPending.current ||
      documentRequestPending.current ||
      displayedDocument?.status === DOCUMENT_STATUS.processing
    ) {
      return
    }

    reviewAllowed.current = false
    setActiveStep(1)
    setIsAwaitingDocument(false)
    setHasUnsubmittedDocument(true)
    documentUpload.reset()
    if (selectFile(nextFile)) {
      void uploadDocument(nextFile)
    }
  }

  function handleOpenStep(step: FaxStep) {
    if (recipientRequestPending.current || sendRequestPending.current) return
    if ((isDeliveryLocked || isSubmitting) && step !== 3) {
      return
    }

    if (step !== 1 && !readyDocument && !isDeliveryLocked) {
      return
    }

    if (step !== 3 && session.fax?.status === FAX_STATUS.FAILED) {
      setIsEditingFailedFax(true)
    }

    if (step === 2) {
      // Clear only the local editor. The saved recipient and quote remain
      // authoritative until a newly entered number is successfully accepted.
      recipientSave.reset()
      setRecipient("")
    }
    if (step !== 3) reviewAllowed.current = false
    setActiveStep(step)
  }

  async function handleDocumentContinue() {
    if (isDeliveryLocked || isSubmitting || documentRequestPending.current) {
      return
    }

    // Back/Continue reuses the document unless a file was explicitly selected.
    if (!hasUnsubmittedDocument && readyDocument) {
      setActiveStep(hasSavedRecipient ? 3 : 2)
      return
    }

    if (!file) return

    if (
      selection.status !== "valid" ||
      documentUpload.state.status === "uploading" ||
      displayedDocument?.status === DOCUMENT_STATUS.processing
    ) {
      return
    }

    await uploadDocument(file)
  }

  async function uploadDocument(selectedFile: File) {
    documentRequestPending.current = true
    setHasUnsubmittedDocument(true)
    setIsAwaitingDocument(false)
    const updatedSession = await documentUpload.upload(selectedFile)

    if (!updatedSession) {
      documentRequestPending.current = false
      setIsAwaitingDocument(false)
      return
    }

    setHasUnsubmittedDocument(false)

    onDocumentUploaded(updatedSession)

    if (updatedSession.document?.status === DOCUMENT_STATUS.ready) {
      documentRequestPending.current = false
      setIsAwaitingDocument(false)
      setActiveStep(hasSavedRecipient ? 3 : 2)
    } else if (updatedSession.document?.status === DOCUMENT_STATUS.processing) {
      setIsAwaitingDocument(true)
    } else {
      documentRequestPending.current = false
    }
  }

  function handleRecipientChange(nextRecipient: string) {
    if (recipientRequestPending.current || sendRequestPending.current || isSubmitting) return
    reviewAllowed.current = false
    setActiveStep(2)
    recipientSave.reset()
    setRecipient(nextRecipient)
  }

  async function handleRecipientContinue() {
    if (!readyDocument || activeStep !== 2 || isDeliveryLocked || isSubmitting ||
      documentRequestPending.current || recipientRequestPending.current || sendRequestPending.current) {
      return
    }
    const validation = validateIsraeliFaxNumber(recipient)
    if (!validation.ok) return

    // Passing through this card is not an edit. Saving an unchanged number
    // would retire a failed delivery that the customer has not answered,
    // discarding the failure they came back to read.
    if (
      session.recipient &&
      validation.normalized === session.recipient.e164
    ) {
      setActiveStep(3)
      return
    }

    recipientRequestPending.current = true
    try {
      const updatedSession = await recipientSave.save(recipient)
      if (updatedSession) {
        onSessionChange(updatedSession)
        setActiveStep(3)
      }
    } finally {
      recipientRequestPending.current = false
    }
  }

  async function handleFaxRetry() {
    if (!readyDocument || isSubmitting || sendRequestPending.current) {
      return
    }
    sendRequestPending.current = true
    try {
      resetZeroPageDelay()
      const accepted = await faxRetry.retry()
      if (accepted) {
        setIsEditingFailedFax(false)
        setIsDeliveryRequested(true)
        setActiveStep(3)
      }
    } finally {
      sendRequestPending.current = false
    }
  }

  async function handleFaxSend() {
    if (!reviewAllowed.current || !readyDocument || !session.recipient ||
      (!quote && !isPaid) || isSubmitting || sendRequestPending.current ||
      documentRequestPending.current || recipientRequestPending.current) return

    if (isAwaitingResend) {
      await handleFaxRetry()
      return
    }

    sendRequestPending.current = true
    try {
      resetZeroPageDelay()
      const accepted = await faxSend.send()
      if (accepted) {
        setIsDeliveryRequested(true)
        setActiveStep(3)
      }
    } finally {
      sendRequestPending.current = false
    }
  }

  return (
    <EntryMotion>
    <section
      className="flex w-full max-w-6xl flex-col gap-4"
      aria-label="תצוגת תהליך שליחת פקס"
      data-fax-step={activeStep}
    >
      <EntryCard layout={!isShowingDelivery} className="min-h-[27rem] gap-0 py-0 shadow-xl shadow-foreground/5">
        {!isShowingDelivery ? (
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
            introPreview={!hasStarted ? <FaxFlowAnimation quote={price} /> : undefined}
            isLocked={isSubmitting || recipientSave.state.status === "saving"}
            recipientForm={readyDocument && !canReview ? (
              <RecipientForm
                compact
                isActive={!isDeliveryLocked && activeStep === 2}
                recipient={recipient}
                save={recipientSave.state}
                onRecipientChange={handleRecipientChange}
                onContinue={() => void handleRecipientContinue()}
              />
            ) : undefined}
            recipientSummary={activeStep !== 2 && hasSavedRecipient && session.recipient ? (
              <RecipientSummary recipient={session.recipient} disabled={isSubmitting || !readyDocument}
                onEdit={() => handleOpenStep(2)} />
            ) : undefined}
            confirmation={canReview ? (
              <SendConfirmation key={confirmationKey} quote={quote} isPaid={isPaid}
                isSending={isSubmitting} sendError={sendState.status === "error" ? sendState.message : null}
                onSend={() => void handleFaxSend()} />
            ) : undefined}
          />
        ) : (
            <FaxDeliveryStatusStep
              summaries={readyDocument && session.recipient ? {
                document: <DocumentSummary document={readyDocument} readOnly />,
                recipient: <RecipientSummary recipient={session.recipient} />,
              } : undefined}
              fax={session.fax}
              fileSummary={readyDocument?.originalName ?? fileSummary}
              recipientSummary={
                session.recipient?.displayValue ?? recipientSummary
              }
              pageCount={pageCount}
              locale={locale}
              beat={beat}
              delayScope={session.document && session.recipient
                ? JSON.stringify([session.document.objectKey, session.recipient.e164])
                : undefined}
              retryState={faxRetry.state}
              isStartingNewFax={isStartingNewFax}
              onRetry={() => void handleFaxRetry()}
              onStartNewFax={onStartNewFax}
              onEditNumber={() => handleOpenStep(2)}
              onEditDocument={() => handleOpenStep(1)}
              isPaid={session.payment?.status === PAYMENT_STATUS.paid}
              paymentAction={session.payment?.status !== PAYMENT_STATUS.paid ? (
                <PaymentCheckout payment={session.payment} quote={quote} onCheckoutOpen={paymentThankYou.expectPayment} />
              ) : undefined}
            />
        )}
      </EntryCard>
      <PaymentThankYouDialog open={paymentThankYou.open} onOpenChange={paymentThankYou.onOpenChange} />
      <EntryGuide animateLayout={!isShowingDelivery} data-guide-position="below">
        <HowItWorks price={price} anchorId="pricing" />
      </EntryGuide>
    </section>
    </EntryMotion>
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
      <Card className="flex min-h-[27rem] items-center justify-center gap-4 p-7 text-muted-foreground">
        {children}
      </Card>
    </section>
  )
}
