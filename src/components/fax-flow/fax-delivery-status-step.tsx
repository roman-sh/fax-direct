"use client"

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import {
  CheckCircle2,
  CircleAlert,
  Clock,
  Download,
  FilePlus2,
  FileText,
  Phone,
  RotateCcw,
} from "lucide-react"

import { DocumentDetails } from "@/components/fax-flow/document-details"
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
import { Button } from "@/components/ui/button"
import { CardContent } from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"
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
  /**
   * Counts session snapshots arriving over the WebSocket. Every change plays
   * one sweep across the card, so the count matters only in that it differs
   * from the last one — two consecutive polls often carry identical state, and
   * the arrival is the thing being shown, not the contents.
   */
  beat: number
  retryState: FaxRetryState
  isStartingNewFax: boolean
  onRetry: () => void
  onStartNewFax: () => void
  onEditNumber: () => void
  onEditDocument: () => void
  /** Replaces the real download in session-free dev previews. */
  onDownloadConfirmation?: () => Promise<void>
}

type DeliveryTone = "active" | "delayed" | "success" | "failure"

type DeliveryPresentation = {
  tone: DeliveryTone
  title: string
  description: string
}

/**
 * Replaces the payment summary inside the third card once the authoritative
 * session confirms payment. Renders exclusively from `session.fax` snapshots;
 * the activity feed below is presentation history and never drives state.
 */
export function FaxDeliveryStatusStep({
  fax,
  fileSummary,
  recipientSummary,
  pageCount,
  locale,
  beat,
  retryState,
  isStartingNewFax,
  onRetry,
  onStartNewFax,
  onEditNumber,
  onEditDocument,
  onDownloadConfirmation = downloadDeliveryConfirmation,
}: FaxDeliveryStatusStepProps) {
  const [isPreparingConfirmation, setIsPreparingConfirmation] = useState(false)
  const [confirmationError, setConfirmationError] = useState<string | null>(null)
  const formatters = useMemo(
    () => createFaxMessageFormatters(locale),
    [locale]
  )
  const entries = useFaxActivityLog(fax, formatters)
  const presentation = getDeliveryPresentation(fax)
  const isFailed = fax?.status === FAX_STATUS.FAILED
  // Only a delivered fax offers a fresh session. A failure is still a paid
  // session with a retry the customer has not used, so sending it away would
  // mean forfeiting what they already paid for.
  const isDelivered = fax?.status === FAX_STATUS.DELIVERED
  // A settled fax receives no further snapshots, so a sweep there would be a
  // heartbeat for something that has stopped rather than a sign of life.
  const isInFlight = !isDelivered && !isFailed

  async function handleDownloadConfirmation() {
    if (isPreparingConfirmation || isStartingNewFax) return

    setIsPreparingConfirmation(true)
    setConfirmationError(null)

    try {
      await onDownloadConfirmation()
    } catch {
      setConfirmationError("לא הצלחנו להוריד את אישור המסירה. נסו שוב.")
    } finally {
      setIsPreparingConfirmation(false)
    }
  }

  return (
    <>
      {/* Keyed so each snapshot replaces the element rather than re-rendering
          it: a one-shot animation restarts only when its element is new, and
          re-rendering the same node leaves it finished and still. */}
      {isInFlight && beat > 0 ? (
        <span
          key={beat}
          aria-hidden="true"
          className="fax-heartbeat pointer-events-none absolute inset-0 z-10"
        />
      ) : null}
      {/* The heading's description slot keeps the current failure and its
          actions immediately visible. The activity log also retains that
          failure as part of the chronological delivery history. Actions sit
          beside the description rather than below the content, leaving the
          body's height untouched in every state. */}
      <CardHeading
        title="סטטוס השליחה"
        description={
          isFailed
            ? formatFaxSnapshotMessage(fax, formatters)
            : presentation.description
        }
        descriptionTone={isFailed ? "destructive" : "muted"}
        actions={
          isFailed ? (
            <FaxFailureActions
              errorCode={fax.error}
              retryState={retryState}
              onRetry={onRetry}
              onEditNumber={onEditNumber}
              onEditDocument={onEditDocument}
            />
          ) : isDelivered ? (
            <Button
              type="button"
              size="lg"
              variant="outline"
              className="gap-2 px-3.5 has-data-[icon=inline-start]:ps-3.5"
              disabled={isStartingNewFax || isPreparingConfirmation}
              onClick={onStartNewFax}
            >
              {isStartingNewFax ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <FilePlus2 data-icon="inline-start" />
              )}
              שליחת פקס נוסף
            </Button>
          ) : null
        }
      />
      <CardContent
        className={cn(
          "flex min-h-0 flex-1 flex-col p-7",
          isDelivered && "py-3"
        )}
      >
        <div
          className={cn(
            "mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-5",
            isDelivered && "gap-3"
          )}
        >
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-3" role="status">
              <DeliveryStateIcon tone={presentation.tone} />
              <h3
                className={cn(
                  "text-lg font-semibold",
                  TONE_TEXT_CLASS[presentation.tone]
                )}
              >
                {presentation.title}
              </h3>
            </div>
            {isDelivered ? (
              <div className="flex flex-col items-start gap-2 ps-10">
                <button
                  type="button"
                  disabled={isPreparingConfirmation || isStartingNewFax}
                  aria-busy={isPreparingConfirmation}
                  onClick={handleDownloadConfirmation}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-medium text-success underline decoration-success/40 underline-offset-4 transition-colors hover:text-foreground focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40 disabled:cursor-default disabled:opacity-60"
                >
                  {isPreparingConfirmation ? (
                    <Spinner className="size-3.5" />
                  ) : (
                    <Download aria-hidden="true" className="size-3.5" />
                  )}
                  <span aria-live="polite">
                    {isPreparingConfirmation ? "מכינים את האישור…" : "הורדת אישור מסירה"}
                  </span>
                </button>
                {confirmationError ? (
                  <p role="alert" className="text-sm text-destructive">
                    {confirmationError}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* A failure with zero or unknown sent pages hides the page row. Partial
              transmission retains the count and bar so the user can see how
              much was sent; shared presentation never changes this rule. */}
          <DocumentDetails
            fileSummary={fileSummary}
            recipientSummary={recipientSummary}
            pageDetails={
              !isFailed || (fax.pagesSent !== null && fax.pagesSent > 0) ? (
                <FaxPageProgress
                  fax={fax}
                  pageCount={pageCount}
                  tone={presentation.tone}
                />
              ) : null
            }
          />
        </div>

        <FaxActivityLog entries={entries} />
      </CardContent>
    </>
  )
}

/** Generates the current session's PDF and starts its attachment download. */
async function downloadDeliveryConfirmation(): Promise<void> {
  // The cookie identifies the delivered fax. The request waits for its Workflow
  // to prepare the PDF; the browser receives only the signed download URL.
  const response = await fetch("/api/session/delivery-confirmation", {
    method: "POST",
  })

  if (!response.ok) {
    throw new Error("Could not prepare delivery confirmation.")
  }

  const { url } = (await response.json()) as { url: string }
  // R2 supplies Content-Disposition: attachment. Browser settings determine
  // whether downloading shows a save dialog; this does not open a popup.
  window.location.assign(url)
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
 * Contextual actions for a final failure. All three recovery paths stay
 * available; the semantic failure code only decides which one is presented
 * as the primary suggestion.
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
  onEditNumber: () => void
  onEditDocument: () => void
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
    edit === "editDocument"
      ? {
          action: "editDocument",
          label: "החלפת המסמך",
          icon: <FileText data-icon="inline-start" />,
          onClick: onEditDocument,
        }
      : edit === "editNumber"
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
    // Shrink-to-fit everywhere the buttons sit beside something, so they take
    // the room they need and no more. Stacked on the smallest phones they are
    // the only thing on their line, and matching the heading width reads as a
    // deliberate pair rather than as two buttons that failed to fit.
    <div className="flex flex-col items-end gap-2 max-[23rem]:items-stretch">
      {/* Side by side while they fit, wrapping when they do not. Beside the
          title this needs no threshold of its own: the heading caps the float
          at whatever the title leaves, so once two buttons no longer fit that
          width they wrap here by themselves, and `grow` widens each to the cap
          so a wrapped pair matches rather than sitting ragged. There is no
          slack to grow into while both share a line, because a float is only
          as wide as its contents ask for.

          They also stack on the smallest phones, where the buttons are below
          the message and there is no float to cap them: the pair needs about
          273px against the heading's 276px, near enough that rounding decides.
          Stacking is the honest answer there — a minimum card width would only
          make a 320px screen scroll sideways, which is worse. */}
      <div className="flex flex-row flex-wrap items-center justify-end gap-2 max-[23rem]:flex-col max-[23rem]:items-stretch">
        {actions.map(({ action, label, icon, onClick }) => (
          <Button
            key={action}
            type="button"
            size="sm"
            variant={action === primary ? "default" : "outline"}
            disabled={isRetrying}
            onClick={onClick}
            className="min-[499px]:grow"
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
}: {
  fax: FaxSessionFax | null
  pageCount: number | null
  tone: DeliveryTone
}) {
  const pagesSent = fax?.pagesSent
  // Before the provider reports totals, fall back to the stored page count so
  // the counter never shows "0 / 0" for a known document.
  const pagesTotal =
    fax && fax.pagesSubmitted > 0 ? fax.pagesSubmitted : (pageCount ?? 0)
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
      // A delay or partial failure retains the page-based position. Repeated
      // snapshots do not advance it; a retry's fresh `queued` resets the bar.
      percent = 15 + (
        pagesTotal > 0
          ? Math.min((pagesSent ?? 0) / pagesTotal, 1) * 80
          : 0
      )
      break
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <bdi dir="ltr" className="font-medium tabular-nums">
          {pagesSent ?? 0} / {pagesTotal > 0 ? pagesTotal : "—"}
        </bdi>
        {showDuration && (
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            <Clock className="size-3.5" aria-hidden="true" />
            <span className="sr-only">זמן שליחה משוער: </span>
            <span>
              <bdi dir="ltr">
                {pagesTotal === 1 ? "~" : pagesTotal === 2 ? "~2" : "2+"}
              </bdi>{" "}
              {pagesTotal === 1 ? "דקה" : "דקות"}
            </span>
          </span>
        )}
      </div>
      <div
        role="progressbar"
        aria-label="התקדמות שליחת הפקס"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(percent)}
        className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-500 ease-out",
            TONE_BAR_CLASS[tone],
            // Pulse while waiting for confirmation without filling the
            // reserved final segment before delivery is confirmed.
            fax?.status === FAX_STATUS.FINALIZING && "animate-pulse"
          )}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  )
}

function FaxActivityLog({ entries }: { entries: FaxActivityEntry[] }) {
  const scrollRef = useRef<HTMLOListElement>(null)
  const isPinnedToLatestRef = useRef(true)
  const isEmpty = entries.length === 0

  // Follow the newest entry unless the user scrolled up to read history.
  useEffect(() => {
    const list = scrollRef.current

    if (list && isPinnedToLatestRef.current) {
      list.scrollTop = list.scrollHeight
    }
  }, [entries])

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
  if (isEmpty) {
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

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-2">
      <h4 className="text-xs font-medium text-muted-foreground">פעילות</h4>
      <ol
        ref={scrollRef}
        onScroll={handleScroll}
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        className="h-24 overflow-y-auto rounded-md border border-border bg-muted/40 px-3 py-2"
      >
        {entries.map((entry, index) => {
          const stepsFromNewest = entries.length - 1 - index
          const isNewest = stepsFromNewest === 0

          return (
            <li
              key={entry.id}
              style={{ opacity: Math.max(1 - stepsFromNewest * 0.16, 0.4) }}
              className={cn(
                "flex items-baseline gap-2 py-0.5 text-sm",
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
                  "shrink-0 select-none",
                  isNewest ? "text-brand" : "invisible"
                )}
              >
                ›
              </span>
              <span className="min-w-0">{entry.message}</span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
