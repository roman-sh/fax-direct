"use client"

import { useEffect, useState } from "react"

import { DocumentSummary } from "@/components/fax-flow/document-summary"
import { FaxDeliveryStatusStep } from "@/components/fax-flow/fax-delivery-status-step"
import { RecipientSummary } from "@/components/fax-flow/recipient-summary"
import { sendLayoutCardClass } from "@/components/fax-flow/send-layout-fields"
import { ZERO_PAGE_DELAY_MS } from "@/components/fax-flow/zero-page-delay-storage"
import { Button } from "@/components/ui/button"
import { estimateFaxPageSeconds } from "@/lib/format-fax-delivery-estimate"
import { formatFaxQuote } from "@/lib/format-fax-quote"
import { FAX_STATUS } from "@/shared/session/fax-session-status"
import type {
  FaxSessionFax,
  FaxSessionQuote,
  FaxSessionReadyDocument,
  FaxSessionRecipient,
} from "@/shared/session/fax-session.types"

const simulatedPollSeconds = 10
const previewTimeScale = 5
const simulatedFailureSeconds = 90

type SimulatedTransmission = {
  fax: FaxSessionFax
  beat: number
  pollsOnPage: number
}

type TransmissionPreviewProps = {
  document: FaxSessionReadyDocument
  recipient: FaxSessionRecipient
  quote: FaxSessionQuote
  failureDocument?: FaxSessionReadyDocument
  onStartNewFax?: () => void
}

export function TransmissionPreview(props: TransmissionPreviewProps) {
  const [run, setRun] = useState({ id: 0, fails: false })
  const [showTimestamp, setShowTimestamp] = useState(true)
  const replay = (fails = false) => setRun((previous) => ({ id: previous.id + 1, fails }))

  return (
    <div className="w-full max-w-[700px] space-y-5">
      <div className="flex flex-wrap gap-2" dir="ltr">
        <Button type="button" size="sm" onClick={() => replay()}>Replay</Button>
        {props.failureDocument && (
          <Button type="button" size="sm" variant="outline" onClick={() => replay(true)}>Replay failure</Button>
        )}
        <Button type="button" size="sm" variant="outline" aria-pressed={showTimestamp} onClick={() => setShowTimestamp((visible) => !visible)}>
          Show last update
        </Button>
      </div>
      <TransmissionRun
        key={run.id}
        document={run.fails && props.failureDocument ? props.failureDocument : props.document}
        recipient={props.recipient}
        quote={props.quote}
        shouldFail={run.fails}
        showTimestamp={showTimestamp}
        onRetry={() => replay(run.fails)}
        onStartNewFax={props.onStartNewFax ?? (() => replay())}
      />
    </div>
  )
}

function TransmissionRun({ document, recipient, quote, shouldFail, showTimestamp, onRetry, onStartNewFax }: TransmissionPreviewProps & {
  shouldFail: boolean
  showTimestamp: boolean
  onRetry: () => void
  onStartNewFax: () => void
}) {
  const [transmission, setTransmission] = useState<SimulatedTransmission>(() => ({
    fax: { status: FAX_STATUS.QUEUED, pagesSent: 0, pagesSubmitted: document.pageCount, error: null },
    beat: 0,
    pollsOnPage: 0,
  }))
  const [isPaid, setIsPaid] = useState(false)

  useEffect(() => {
    if (transmission.fax.status === FAX_STATUS.DELIVERED || transmission.fax.status === FAX_STATUS.FAILED) return

    const timeout = setTimeout(() => {
      const { fax, beat, pollsOnPage } = transmission
      let pagesSent = fax.pagesSent ?? 0
      let status = fax.status
      let nextPollsOnPage = pollsOnPage

      if (shouldFail && (beat + 1) * simulatedPollSeconds >= simulatedFailureSeconds) status = FAX_STATUS.FAILED
      else if (status === FAX_STATUS.QUEUED) status = FAX_STATUS.SENDING
      else if (status === FAX_STATUS.FINALIZING) status = FAX_STATUS.DELIVERED
      else if (status === FAX_STATUS.SENDING && !shouldFail) {
        nextPollsOnPage++
        if (nextPollsOnPage * simulatedPollSeconds >= estimateFaxPageSeconds(pagesSent)) {
          pagesSent++
          nextPollsOnPage = 0
          if (pagesSent === fax.pagesSubmitted) status = FAX_STATUS.FINALIZING
        }
      }

      setTransmission({
        fax: { ...fax, status, pagesSent, error: status === FAX_STATUS.FAILED ? "NO_ANSWER" : null },
        beat: beat + 1,
        pollsOnPage: nextPollsOnPage,
      })
    }, simulatedPollSeconds * 1000 / previewTimeScale)

    return () => clearTimeout(timeout)
  }, [shouldFail, transmission])

  return (
    <div className="space-y-5" dir="rtl">
      <RecipientSummary recipient={recipient} />
      <DocumentSummary document={document} readOnly />
      <section aria-label="סטטוס השליחה" className={sendLayoutCardClass}>
        <FaxDeliveryStatusStep
          stacked
          fax={transmission.fax}
          fileSummary={document.originalName}
          recipientSummary={recipient.displayValue}
          pageCount={document.pageCount}
          locale="he-IL"
          beat={transmission.beat}
          previewTimeScale={previewTimeScale}
          previewDelayReached={shouldFail && transmission.beat * simulatedPollSeconds * 1000 >= ZERO_PAGE_DELAY_MS}
          showLastUpdate={showTimestamp}
          retryState={{ status: "idle" }}
          isStartingNewFax={false}
          onRetry={onRetry}
          onStartNewFax={onStartNewFax}
          onEditNumber={onStartNewFax}
          onEditDocument={onStartNewFax}
          onSendConfirmation={async () => {}}
          isPaid={isPaid}
          paymentAction={!isPaid && (
            <Button type="button" onClick={() => setIsPaid(true)}>
              לתשלום <bdi dir="ltr">{formatFaxQuote(quote)}</bdi>
            </Button>
          )}
        />
      </section>
    </div>
  )
}
