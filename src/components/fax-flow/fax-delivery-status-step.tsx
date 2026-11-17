"use client"

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { motion } from "motion/react"
import {
  CheckCircle2,
  CircleAlert,
  Clock,
  FilePlus2,
  FileText,
  Phone,
  RotateCcw,
} from "lucide-react"

import { DocumentDetails } from "@/components/fax-flow/document-details"
import { DeliveryConfirmationPopover } from "@/components/fax-flow/delivery-confirmation-popover"
import { FaxLogMessage } from "@/components/fax-flow/fax-log-message"
import {
  createFaxMessageFormatters,
  formatFaxSnapshotMessage,
  type FaxUiLocale,
} from "@/components/fax-flow/fax-status-messages"
import { CardHeading } from "@/components/fax-flow/flow-card"
import {
  useFaxActivityLog,
  type FaxActivityEntry,
} from "@/components/fax-flow/use-fax-activity-log"
import type { FaxRetryState } from "@/components/fax-flow/use-fax-retry"
import { ZERO_PAGE_DELAY_MS } from "@/components/fax-flow/zero-page-delay-storage"
import { Button } from "@/components/ui/button"
import { CardContent } from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"
import { estimateFaxPageSeconds, formatFaxDeliveryEstimate } from "@/lib/format-fax-delivery-estimate"
import { cn } from "@/lib/utils"
import { FAX_STATUS } from "@/shared/session/fax-session-status"
import type {
  FaxFailureSemanticCode,
  FaxSessionFax,
} from "@/shared/session/fax-session.types"

type FaxDeliveryStatusStepProps = {
  fax: FaxSessionFax | null
  fileSummary: string
  recipientSummary: string
  pageCount: number | null
  locale: FaxUiLocale
  /** Counts fresh socket snapshots, including identical progress updates. */
  beat: number
  /** Document and recipient identify this tab's persisted delay notice. */
  delayScope?: string
  retryState: FaxRetryState
  isStartingNewFax: boolean
  onRetry: () => void
  onStartNewFax: () => void
  onEditNumber: () => void
  onEditDocument: () => void
  /** Unpaid delivered sessions provide checkout here; paid sessions offer New fax. */
  paymentAction?: ReactNode
  isPaid?: boolean
  /** Replaces the real email request in session-free dev previews. */
  onSendConfirmation?: (email: string) => Promise<void>
  /** Read-only summaries share their motion identities with the entry panels. */
  summaries?: { document: ReactNode; recipient: ReactNode }
  /** The send layout shows its read-only details above the transmission card. */
  stacked?: boolean
  /** The dev preview can hide the timestamp for comparison. */
  showLastUpdate?: boolean
  /** Lets the local preview compress the time between simulated polls. */
  previewTimeScale?: number
  /** Simulates the browser's first-page delay notice without touching session storage. */
  previewDelayReached?: boolean
}

type DeliveryTone = "active" | "delayed" | "success" | "failure"

type DeliveryPresentation = {
  tone: DeliveryTone
  title: string
  description: string
}

/**
 * Replaces confirmation after send acknowledgment.
 * The page count and delivery outcome come from `session.fax` snapshots.
 */
export function FaxDeliveryStatusStep({
  fax,
  fileSummary,
  recipientSummary,
  pageCount,
  locale,
  beat,
  delayScope,
  retryState,
  isStartingNewFax,
  onRetry,
  onStartNewFax,
  onEditNumber,
  onEditDocument,
  paymentAction,
  isPaid = false,
  onSendConfirmation,
  summaries,
  stacked = false,
  showLastUpdate = stacked,
  previewTimeScale,
  previewDelayReached,
}: FaxDeliveryStatusStepProps) {
  const [isSendingConfirmation, setIsSendingConfirmation] = useState(false)
  const formatters = useMemo(
    () => createFaxMessageFormatters(locale),
    [locale]
  )
  const { entries, observation } = useFaxActivityLog(fax, formatters, beat, delayScope, !stacked, previewDelayReached)
  const presentation = getDeliveryPresentation(fax)
  const isFailed = fax?.status === FAX_STATUS.FAILED
  // A failed fax keeps retry and editing actions in the current session.
  // A delivered fax offers a fresh session for another document.
  const isDelivered = fax?.status === FAX_STATUS.DELIVERED
  const firstPageDelayed = stacked && observation?.firstPageDelayed === true &&
    fax?.pagesSent === 0 && !isFailed && !isDelivered
  // Zero-page failures hide the progress row; partial transmissions retain it.
  const pageProgress = !isFailed || (fax.pagesSent !== null && fax.pagesSent > 0)
    ? <FaxPageProgress
        fax={fax}
        pageCount={pageCount}
        tone={firstPageDelayed ? "delayed" : presentation.tone}
        alignLogLeft={Boolean(summaries)}
        estimateBeat={stacked ? observation?.lastUpdatedAt ?? 0 : undefined}
        paused={firstPageDelayed}
        previewTimeScale={previewTimeScale}
        showLabels={stacked}
      />
    : null
  const failureMessage = isFailed ? formatFaxSnapshotMessage(fax, formatters) : null
  const actions = isFailed ? (
    <FaxFailureActions
      errorCode={fax.error}
      retryState={retryState}
      onRetry={onRetry}
      onEditNumber={stacked ? undefined : onEditNumber}
      onEditDocument={stacked ? undefined : onEditDocument}
    />
  ) : isDelivered ? paymentAction ?? (
    <Button
      type="button"
      size="lg"
      variant="outline"
      className="gap-2 px-3.5 has-data-[icon=inline-start]:ps-3.5"
      disabled={isStartingNewFax || isSendingConfirmation}
      onClick={onStartNewFax}
    >
      {isStartingNewFax ? <Spinner data-icon="inline-start" /> : <FilePlus2 data-icon="inline-start" />}
      שליחת פקס נוסף
    </Button>
  ) : null
  const Heading = stacked ? "h2" : "h3"
  const status = (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3" role="status">
      <div className="flex min-w-0 items-center gap-3">
        <DeliveryStateIcon tone={presentation.tone} />
        <Heading className={cn("text-lg font-semibold", TONE_TEXT_CLASS[presentation.tone])}>
          {presentation.title}
        </Heading>
      </div>
      {isDelivered && isPaid && (
        <span className="ms-auto shrink-0 -rotate-6 cursor-default select-none rounded-md border-2 border-success/40 px-3 py-0.5 text-base font-semibold text-success/80">
          שולם
        </span>
      )}
    </div>
  )
  const confirmation = isDelivered && (
    <DeliveryConfirmationPopover
      disabled={isStartingNewFax}
      inActivityLog={stacked}
      onSendingChange={setIsSendingConfirmation}
      onSendConfirmation={onSendConfirmation}
    />
  )
  const activity = <FaxActivityLog
    entries={entries}
    dir={locale === "he-IL" ? "rtl" : "ltr"}
    stacked={stacked}
    lastUpdatedAt={showLastUpdate ? observation?.lastUpdatedAt : undefined}
    footer={stacked ? confirmation : undefined}
  />

  if (stacked) {
    return (
      <>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          {status}
          {isDelivered ? (
            // Match the title's line height so the button stays centered
            // without making the header taller when it fits beside the title.
            <div className="ms-auto flex h-7 shrink-0 items-center">{actions}</div>
          ) : actions}
        </div>
        {failureMessage && <p className="text-sm text-destructive">{failureMessage}</p>}
        {pageProgress}
        {activity}
      </>
    )
  }

  return (
    <>
      {/* The heading's description slot keeps the current failure and its
          actions immediately visible. The activity log also retains that
          failure as part of the chronological delivery history. Actions sit
          beside the description rather than below the content, leaving the
          body's height untouched in every state. */}
      <CardHeading
        title="סטטוס השליחה"
        description={failureMessage ?? presentation.description}
        descriptionTone={isFailed ? "destructive" : "muted"}
        actions={actions}
      />
      <CardContent
        className={cn(
          "flex min-h-0 flex-1 flex-col p-5 sm:p-7",
          !summaries && isDelivered && "py-3"
        )}
      >
        <div
          dir="rtl"
          data-entry-layout="delivery"
          className={cn(
            "relative grid flex-1 gap-4",
            summaries && "md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:grid-rows-[auto_1fr]"
          )}
        >
          {summaries ? <>
            <div data-delivery-document
              className="relative min-w-0 self-start md:col-start-1 md:row-start-1">
              {summaries.document}
            </div>
            <div data-delivery-recipient
              className="relative min-w-0 self-start md:col-start-1 md:row-start-2">
              {summaries.recipient}
            </div>
          </> : null}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ opacity: { duration: 0.3, delay: 0.2 } }}
            data-transmission-panel
            className={cn(
              "flex min-w-0 flex-col gap-5",
              summaries && "rounded-xl bg-muted/25 p-4 sm:p-5 md:col-start-2 md:row-start-1 md:row-span-2"
            )}
          >
            <div
              className={cn(
                "mx-auto flex w-full flex-1 flex-col justify-center gap-5",
                !summaries && "max-w-xl",
                isDelivered && "gap-3"
              )}
            >
              <div className="flex flex-col gap-2">
                {status}
                {confirmation && (
                  <div className="flex flex-col items-start gap-2 ps-10">
                    {confirmation}
                  </div>
                )}
              </div>

              {summaries ? pageProgress : (
                <DocumentDetails
                  fileSummary={fileSummary}
                  recipientSummary={recipientSummary}
                  pageDetails={pageProgress}
                />
              )}
            </div>
            {activity}
          </motion.div>
        </div>
      </CardContent>
    </>
  )
}

type FaxFailureAction = "retry" | "editNumber" | "editDocument"

type FailureGuidance = {
  /**
   * The action worth emphasizing, or null when none is. Retry is always
   * offered; a null primary leaves every button quiet, which is how a failure
   * says "we cannot recommend anything here" rather than steering.
   */
  primary: FaxFailureAction | null
  /** The one edit worth offering, if the failure points at one. */
  edit: Exclude<FaxFailureAction, "retry"> | null
}

/**
 * What each failure suggests the customer should do.
 *
 * `edit` follows a rule rather than a judgement: the document when the PDF
 * itself failed to convert, the fax number in every other case. The provider
 * cannot reliably distinguish a wrong number from a bad route — an auto-answer
 * voice line returns the same generic telephony error as a carrier fault — so
 * withholding the edit means guessing on the customer's behalf and sometimes
 * stranding them. On mobile the collapsed cards are not tappable, which makes
 * this button the only way back to the number.
 *
 * `primary` carries what confidence we do have. It only sets emphasis; both
 * routes are always present.
 */
const FAILURE_GUIDANCE: Record<FaxFailureSemanticCode, FailureGuidance> = {
  // A machine answered and is occupied, so the number reached something.
  BUSY: { primary: "retry", edit: "editNumber" },

  // Nothing answered. The machine may be off, or the number may be wrong;
  // retrying is the cheaper of the two to try first.
  NO_ANSWER: { primary: "retry", edit: "editNumber" },

  // A person answered, so this is not a fax line. Retrying calls them again.
  VOICE_ANSWERED: { primary: "editNumber", edit: "editNumber" },

  // The provider could not parse or route the number. Retrying cannot help.
  INVALID_NUMBER: { primary: "editNumber", edit: "editNumber" },

  // The number cannot be dialled, commonly because it is disconnected.
  DESTINATION_UNAVAILABLE: { primary: "editNumber", edit: "editNumber" },

  // The destination refused the call. A refusal is a decision, not a glitch,
  // so repeating it is the less promising of the two.
  CALL_REJECTED: { primary: "editNumber", edit: "editNumber" },

  // No carrier route right now. InterFAX reroutes later attempts through
  // different lines, so a retry genuinely differs from this one.
  ROUTE_UNAVAILABLE: { primary: "retry", edit: "editNumber" },

  // Something answered but the two could not negotiate a fax session.
  FAX_INCOMPATIBLE: { primary: "retry", edit: "editNumber" },

  // The connection dropped mid-transmission, so the call had been established.
  TRANSMISSION_INTERRUPTED: { primary: "retry", edit: "editNumber" },

  // A generic telephony error. InterFAX documents the whole 99xx range as call
  // setup failures that do not necessarily prevent a later transmission,
  // because it reroutes on subsequent attempts.
  CONNECTION_FAILED: { primary: "retry", edit: "editNumber" },

  // The PDF could not be prepared, so the same file fails the same way. Retry
  // stays available for a transient conversion fault only.
  DOCUMENT_PROCESSING_FAILED: {
    primary: "editDocument",
    edit: "editDocument",
  },

  // Deliberately stopped; nothing is wrong with the number or the document.
  CANCELED: { primary: "retry", edit: "editNumber" },

  // A provider-side outage. Time is the only fix.
  SERVICE_UNAVAILABLE: { primary: "retry", edit: "editNumber" },

  // Unclassified application or provider failure. Do not steer the customer
  // toward changing valid input when we have no evidence that it caused the
  // problem.
  UNKNOWN_FAILURE: { primary: "retry", edit: null },

  // Every page was transmitted but never confirmed, so the recipient may
  // already hold the document. Nothing is emphasized: the message asks them to
  // check first, because retrying may simply send it twice.
  DELIVERY_UNCONFIRMED: { primary: null, edit: "editNumber" },

  // Part of the document arrived. Retrying resends all of it.
  PARTIAL_TRANSMISSION: { primary: null, edit: "editNumber" },
}

/** Falls back to the unknown-failure row for a snapshot missing its code. */
function getFailureGuidance(
  errorCode: FaxFailureSemanticCode | null
): FailureGuidance {
  return FAILURE_GUIDANCE[errorCode ?? "UNKNOWN_FAILURE"]
}

/**
 * The stacked layout retries with the saved inputs. The older delivery
 * layout still passes its contextual edit callbacks.
 */
function FaxFailureActions({
  errorCode,
  retryState,
  onRetry,
  onEditNumber,
  onEditDocument,
}: {
  errorCode: FaxFailureSemanticCode | null
  retryState: FaxRetryState
  onRetry: () => void
  onEditNumber?: () => void
  onEditDocument?: () => void
}) {
  const { primary, edit } = getFailureGuidance(errorCode)
  const isRetrying = retryState.status === "starting"

  // At most two buttons: retry is always offered, joined by the one edit the
  // failure points at. Offering both edits would ask the customer to diagnose
  // their own failure, and the document and recipient cards stay reachable for
  // anything the message did not anticipate.
  const editAction: {
    action: FaxFailureAction
    label: string
    icon: ReactNode
    onClick: () => void
  } | null =
    edit === "editDocument" && onEditDocument
      ? {
          action: "editDocument",
          label: "החלפת המסמך",
          icon: <FileText data-icon="inline-start" />,
          onClick: onEditDocument,
        }
      : edit === "editNumber" && onEditNumber
        ? {
            action: "editNumber",
            label: "עריכת מספר הפקס",
            icon: <Phone data-icon="inline-start" />,
            onClick: onEditNumber,
          }
        : null

  const retryAction = {
    action: "retry" as const,
    label: "שליחה מחדש",
    icon: isRetrying ? (
      <Spinner data-icon="inline-start" />
    ) : (
      <RotateCcw data-icon="inline-start" />
    ),
    onClick: onRetry,
  }

  // First in the flex row is the rightmost button in the RTL card, so whatever
  // the failure points at leads. With no primary, retry keeps its usual place
  // and simply carries no emphasis.
  const actions =
    editAction && primary === editAction.action
      ? [editAction, retryAction]
      : [retryAction, ...(editAction ? [editAction] : [])]

  return (
    <div className="flex flex-col items-end gap-2">
      {/* Keep the pair together beside the heading when it fits. If even a
          full heading row is too narrow, wrap the buttons at their natural
          widths; grow makes wrapped buttons fill their available line. */}
      <div className="flex max-w-full flex-row flex-wrap items-center justify-end gap-2">
        {actions.map(({ action, label, icon, onClick }) => (
          <Button
            key={action}
            type="button"
            size="sm"
            variant={action === primary ? "default" : "outline"}
            disabled={isRetrying}
            onClick={onClick}
            className="grow"
          >
            {icon}
            {label}
          </Button>
        ))}
      </div>
      {/* Bounded so a long message cannot widen the heading and squeeze the
          title beside it; the card has no spare height to give. */}
      {retryState.status === "error" ? (
        <p role="alert" className="max-w-64 text-end text-sm text-destructive">
          {retryState.message}
        </p>
      ) : null}
    </div>
  )
}

const TONE_TEXT_CLASS: Record<DeliveryTone, string> = {
  active: "text-brand",
  delayed: "text-warning",
  success: "text-success",
  failure: "text-destructive",
}

function getDeliveryPresentation(
  fax: FaxSessionFax | null
): DeliveryPresentation {
  const activeDescription = "אנחנו מעדכנים כאן את מצב השליחה בזמן אמת."

  if (!fax) {
    return {
      tone: "active",
      title: "מתחילים את השליחה",
      description: activeDescription,
    }
  }

  switch (fax.status) {
    case FAX_STATUS.QUEUED:
      return {
        tone: "active",
        title: "ממתין בתור לשליחה",
        description: activeDescription,
      }
    case FAX_STATUS.SENDING:
      return {
        tone: "active",
        title: "שולחים את הפקס",
        description: activeDescription,
      }
    case FAX_STATUS.FINALIZING:
      return {
        tone: "active",
        title: "ממתינים לאישור המסירה",
        description: activeDescription,
      }
    case FAX_STATUS.SERVICE_DELAYED:
      return {
        tone: "delayed",
        title: "השליחה מתעכבת",
        description: activeDescription,
      }
    case FAX_STATUS.DELIVERED:
      return {
        tone: "success",
        title: "הפקס נמסר בהצלחה",
        description: "השליחה הושלמה ואושרה.",
      }
    case FAX_STATUS.FAILED:
      return {
        tone: "failure",
        title: "השליחה נכשלה",
        description: "השליחה לא הושלמה.",
      }
  }
}

function DeliveryStateIcon({ tone }: { tone: DeliveryTone }) {
  if (tone === "success") {
    return <CheckCircle2 className="size-6 shrink-0 text-success" />
  }

  if (tone === "failure") {
    return <CircleAlert className="size-6 shrink-0 text-destructive" />
  }

  if (tone === "delayed") {
    return <Clock className="size-6 shrink-0 text-warning" />
  }

  return <Spinner className="size-6 shrink-0 text-brand" />
}

const TONE_BAR_CLASS: Record<DeliveryTone, string> = {
  active: "bg-brand",
  delayed: "bg-warning",
  success: "bg-success",
  failure: "bg-destructive",
}

function FaxPageProgress({
  fax,
  pageCount,
  tone,
  alignLogLeft = false,
  estimateBeat,
  paused = false,
  previewTimeScale = 1,
  showLabels = false,
}: {
  fax: FaxSessionFax | null
  pageCount: number | null
  tone: DeliveryTone
  alignLogLeft?: boolean
  estimateBeat?: number
  paused?: boolean
  previewTimeScale?: number
  showLabels?: boolean
}) {
  const pagesSent = fax?.pagesSent
  // Before the provider reports totals, fall back to the stored page count so
  // the counter never shows "0 / 0" for a known document.
  const pagesTotal =
    fax && fax.pagesSubmitted > 0 ? fax.pagesSubmitted : (pageCount ?? 0)
  const confirmedPages = pagesSent ?? 0
  const isSending = fax?.status === FAX_STATUS.SENDING
  const canEstimate = estimateBeat !== undefined && confirmedPages < pagesTotal &&
    (isSending || fax?.status === FAX_STATUS.SERVICE_DELAYED)
  const [estimate, setEstimate] = useState<{ page: number; startedAt: number; fraction: number } | null>(null)

  // Recalculate only as snapshots arrive. A quiet connection leaves the bar
  // still, and the estimated fill stops short of the next confirmed page.
  useEffect(() => {
    if (!canEstimate) {
      setEstimate(null)
      return
    }
    if (!isSending || paused) return

    const now = performance.now()
    setEstimate((previous) => {
      if (!previous || previous.page !== confirmedPages) {
        return { page: confirmedPages, startedAt: now, fraction: 0 }
      }

      const elapsedMs = (now - previous.startedAt) * previewTimeScale
      // While dialing the first page, leave more room for confirmed progress.
      const fraction = confirmedPages === 0
        ? Math.min(elapsedMs / ZERO_PAGE_DELAY_MS, 1) * 0.6
        : Math.min(elapsedMs / (estimateFaxPageSeconds(confirmedPages) * 1000), 0.85)
      return fraction > previous.fraction ? { ...previous, fraction } : previous
    })
  }, [canEstimate, confirmedPages, estimateBeat, isSending, paused, previewTimeScale])
  const estimatedPageFraction = canEstimate && estimate?.page === confirmedPages ? estimate.fraction : 0
  // A rough estimate for the whole fax, not a countdown as pages are sent.
  const showDuration = pagesTotal > 0 && tone !== "success" && tone !== "failure"
  // This measures delivery milestones, not elapsed time: queueing contributes
  // 10%, transmission starts at 15%, and sent pages share the next 80%.
  // Reserve the last 5% for confirmed delivery, even after every page is sent.
  let percent = 0

  switch (fax?.status) {
    case FAX_STATUS.QUEUED:
      percent = 10
      break
    case FAX_STATUS.FINALIZING:
      percent = 95
      break
    case FAX_STATUS.DELIVERED:
      percent = 100
      break
    case FAX_STATUS.SENDING:
    case FAX_STATUS.SERVICE_DELAYED:
    case FAX_STATUS.FAILED:
      // Use confirmed pages on failure. A temporary service delay holds any
      // estimate in place, and a fresh queued status starts a new estimate.
      percent = 15 + (
        pagesTotal > 0
          ? Math.min((confirmedPages + estimatedPageFraction) / pagesTotal, 1) * 80
          : 0
      )
      break
  }

  const lastProgress = useRef<number | null>(null)
  const displayedPercent = paused ? lastProgress.current ?? percent : percent
  useLayoutEffect(() => {
    if (!paused) lastProgress.current = percent
  }, [paused, percent])

  return (
    <div className={cn("flex flex-col gap-2", showLabels && "@container")}>
      <div className={cn("flex flex-wrap items-center gap-y-1 text-sm", showLabels ? "justify-between gap-x-2" : "gap-x-4")}>
        <span className={cn("inline-flex items-center", showLabels ? "gap-0.5 whitespace-nowrap @max-[20rem]:gap-1.5 sm:gap-1" : "gap-1.5")}>
          {showLabels && (
            <span className="inline-flex items-center gap-0.5 text-xs leading-tight text-muted-foreground sm:gap-1">
              <FileText className="size-4.5 shrink-0" aria-hidden="true" />
              <span className="@max-[20rem]:sr-only">עמודים שנשלחו</span>
            </span>
          )}
          <bdi dir={showLabels ? "rtl" : "ltr"} className="font-medium tabular-nums">
            {pagesSent ?? 0}{showLabels ? " מתוך " : " / "}{pagesTotal > 0 ? pagesTotal : "—"}
          </bdi>
        </span>
        {showDuration && (
          <span className={cn("inline-flex items-center text-muted-foreground", showLabels ? "ms-auto gap-0.5 whitespace-nowrap @max-[20rem]:gap-1.5 sm:gap-1" : "gap-1.5")}>
            <Clock className={showLabels ? "size-4.5 shrink-0" : "size-3.5"} aria-hidden="true" />
            <span className={showLabels ? "text-xs leading-tight @max-[20rem]:sr-only" : "sr-only"}>
              {showLabels ? "זמן משוער" : "זמן שליחה משוער: "}
            </span>
            <span className={showLabels ? "font-medium text-foreground" : undefined}>
              {formatFaxDeliveryEstimate(pagesTotal)}
            </span>
          </span>
        )}
      </div>
      <div
        role="progressbar"
        aria-label="התקדמות שליחת הפקס"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(displayedPercent)}
        aria-valuetext={canEstimate ? `נשלחו ${confirmedPages} מתוך ${pagesTotal} עמודים` : undefined}
        className={cn(
          "h-1.5 overflow-hidden bg-muted",
          // The centered log is max-w-xl. Mirror only its left inset; keep
          // the right edge and counter at the full panel width. On narrower
          // screens the inset becomes zero, matching the full-width log.
          alignLogLeft ? "ml-[max(0px,calc((100%-var(--container-xl))/2))]" : "w-full"
        )}
      >
        <div
          className={cn(
            "h-full",
            tone !== "failure" && "transition-[width] duration-500 ease-out motion-reduce:transition-none",
            TONE_BAR_CLASS[tone]
          )}
          style={{ width: `${displayedPercent}%` }}
        />
      </div>
    </div>
  )
}

const LAST_UPDATE_TIME_FORMAT = new Intl.DateTimeFormat("he-IL", {
  hour: "2-digit", minute: "2-digit", second: "2-digit",
})

/** Tick toward the latest snapshot time, capping longer gaps at ten steps. */
function FaxLastUpdateTime({ timestamp }: { timestamp: number }) {
  const targetSecond = Math.floor(timestamp / 1_000)
  const [shownSecond, setShownSecond] = useState(targetSecond)
  const shownSecondRef = useRef(targetSecond)

  useEffect(() => {
    const start = shownSecondRef.current
    const secondsToAdvance = targetSecond - start
    if (secondsToAdvance <= 0) {
      shownSecondRef.current = targetSecond
      setShownSecond(targetSecond)
      return
    }

    const steps = Math.min(secondsToAdvance, 10)
    let step = 0
    const timer = setInterval(() => {
      step += 1
      const next = start + Math.floor(secondsToAdvance * step / steps)
      shownSecondRef.current = next
      setShownSecond(next)
      if (step === steps) clearInterval(timer)
    }, 40)
    return () => clearInterval(timer)
  }, [targetSecond])

  return (
    <time dateTime={new Date(timestamp).toISOString()} dir="ltr" className="font-mono tabular-nums">
      {LAST_UPDATE_TIME_FORMAT.format(shownSecond * 1_000)}
    </time>
  )
}

function FaxActivityLog({ entries, dir, stacked, lastUpdatedAt, footer }: {
  entries: FaxActivityEntry[]
  dir: "rtl" | "ltr"
  stacked: boolean
  lastUpdatedAt?: number
  footer?: ReactNode
}) {
  const scrollRef = useRef<HTMLOListElement>(null)
  const isPinnedToLatestRef = useRef(true)
  const [pointToConfirmation, setPointToConfirmation] = useState(false)
  const isEmpty = entries.length === 0
  const hasFooter = Boolean(footer)
  const markerClass = cn("shrink-0 text-brand select-none", stacked && "w-3 text-center")

  useEffect(() => {
    if (!hasFooter) {
      setPointToConfirmation(false)
      return
    }

    const timer = setTimeout(() => setPointToConfirmation(true), 1000)
    return () => clearTimeout(timer)
  }, [hasFooter])

  // Scroll after the new row is laid out and before it can paint clipped.
  // A user who scrolled up to read history keeps their position.
  useLayoutEffect(() => {
    const list = scrollRef.current

    if (list && isPinnedToLatestRef.current) {
      list.scrollTop = list.scrollHeight
    }
  }, [entries, hasFooter])

  function handleScroll() {
    const list = scrollRef.current

    if (list) {
      isPinnedToLatestRef.current =
        list.scrollHeight - list.scrollTop - list.clientHeight < 8
    }
  }

  // A failed fax restored after refresh has no non-failure history to show, and
  // an empty console box would only draw attention to nothing. Its space is
  // still reserved: the card cannot scroll, so releasing the height would let
  // the centred summary drop, and a fax failing mid-flight would jolt the rows
  // downward at the exact moment the customer is reading them. Reserving it as
  // an invisible copy keeps the two heights from drifting apart.
  if (isEmpty && !stacked) {
    return (
      <div
        aria-hidden="true"
        className="invisible mx-auto flex w-full max-w-xl flex-col gap-2"
      >
        <h4 className="text-xs font-medium">פעילות</h4>
        <div className="h-24" />
      </div>
    )
  }

  const log = (
    <ol
      ref={scrollRef}
      onScroll={handleScroll}
      role="log"
      aria-live="polite"
      aria-relevant="additions"
      className={cn(
        "overflow-y-auto",
        stacked ? "min-h-0 flex-1 [overflow-anchor:none]" : "h-24 rounded-md border border-border bg-muted/40 px-3 py-2"
      )}
    >
      {entries.map((entry, index) => {
        const stepsFromNewest = entries.length - 1 - index
        const isNewest = stepsFromNewest === 0

        return (
          <li
            key={entry.id}
            style={stacked ? undefined : { opacity: Math.max(1 - stepsFromNewest * 0.16, 0.4) }}
            className={cn(
              "flex items-baseline py-0.5 text-sm leading-5",
              stacked ? "gap-0.5" : "gap-2",
              isNewest
                ? "font-medium text-foreground"
                : "text-muted-foreground"
            )}
          >
            {/* Written pointing away from the text and rendered pointing at
                it. This is one of Unicode's mirrored pairs, so a right-facing
                character is drawn left-facing inside a right-to-left line;
                choosing it by how it should look leaves it aimed off the edge
                of the card. */}
            <span
              aria-hidden="true"
              className={cn(
                markerClass,
                (!isNewest || (hasFooter && pointToConfirmation)) && "invisible"
              )}
            >
              ›
            </span>
            {stacked ? <span dir={dir} className="min-w-0 flex-1 whitespace-pre-wrap">{entry.message}</span>
              : <FaxLogMessage message={entry.message} dir={dir} />}
          </li>
        )
      })}
    </ol>
  )

  return (
    <div className={cn("flex w-full flex-col gap-2", !stacked && "mx-auto max-w-xl")}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <h4 className="font-medium">פעילות</h4>
        {lastUpdatedAt !== undefined && (
          <span>עדכון אחרון <FaxLastUpdateTime timestamp={lastUpdatedAt} /></span>
        )}
      </div>
      {stacked ? (
        // Four 1.5rem rows. The confirmation action occupies the last row
        // after delivery, so adding it only shrinks the scrollable area.
        <div data-fax-activity-box className="box-content flex h-24 flex-col rounded-md border border-border bg-muted/40 py-2 ps-2 pe-3">
          {log}
          {hasFooter && (
            <div className="flex h-6 shrink-0 items-stretch gap-0.5 text-sm leading-5">
              <span aria-hidden="true" className={cn(markerClass, "self-center", !pointToConfirmation && "invisible")}>›</span>
              {footer}
            </div>
          )}
        </div>
      ) : log}
    </div>
  )
}
