"use client"

import { useState } from "react"
import { FileText, Phone, Send } from "lucide-react"

import { PreviewCase, PreviewPage, useLocalStep } from "@/app/dev/_preview"
import { DocumentStep } from "@/components/fax-flow/document-step"
import { FaxDeliveryStatusStep } from "@/components/fax-flow/fax-delivery-status-step"
import { FlowCard } from "@/components/fax-flow/flow-card"
import { RecipientStep } from "@/components/fax-flow/recipient-step"
import { Button } from "@/components/ui/button"
import { FAX_STATUS } from "@/shared/session/fax-session-status"
import type {
  FaxFailureSemanticCode,
  FaxSessionFax,
} from "@/shared/session/fax-session.types"

/**
 * Every delivery state the status card can show, including failures that are
 * otherwise unreachable without a real fax going wrong in exactly that way.
 * The failure list covers the shapes that stress the layout: the shortest
 * message, the longest, both emphasis rules, and the two codes that offer no
 * emphasis at all.
 */
const DOCUMENT = {
  objectKey: "PREVIEW-DELIVERY",
  originalName: "two_pages.pdf",
  pageCount: 2,
  sizeBytes: 399873,
  format: "pdf",
  status: "ready",
} as const

const PROGRESS_CASES: {
  label: string
  note: string
  fax: FaxSessionFax | null
}[] = [
  {
    label: "fax: null",
    note: "No provider status yet, while the document is loaded and submitted.",
    fax: null,
  },
  {
    label: "queued",
    note: "Accepted by the provider; the delivery bar advances to 10%.",
    fax: fax(FAX_STATUS.QUEUED, 0, 2),
  },
  {
    label: "sending — one page",
    note: "A static estimate of about one minute for a one-page fax.",
    fax: fax(FAX_STATUS.SENDING, 0, 1),
  },
  {
    label: "sending — 0 of 2",
    note: "Transmission underway with no pages sent yet: 15%.",
    fax: fax(FAX_STATUS.SENDING, 0, 2),
  },
  {
    label: "sending — 1 of 2",
    note: "One of two pages sent: 55%, including setup milestones.",
    fax: fax(FAX_STATUS.SENDING, 1, 2),
  },
  {
    label: "sending — 1 of 5",
    note: "One of five pages sent: 31%. Each page contributes a smaller share.",
    fax: fax(FAX_STATUS.SENDING, 1, 5),
  },
  {
    label: "finalizing — 2 of 2",
    note: "Every page sent: hold at 95% until delivery is confirmed.",
    fax: fax(FAX_STATUS.FINALIZING, 2, 2),
  },
  {
    label: "service_delayed",
    note: "A temporary provider hold; amber rather than red.",
    fax: fax(FAX_STATUS.SERVICE_DELAYED, 0, 2),
  },
]

const FAILURE_CASES: {
  code: FaxFailureSemanticCode
  note: string
  pagesSent: number | null
}[] = [
  {
    code: "UNKNOWN_FAILURE",
    note: "Submission failed before page progress was known; no page row or invented zero.",
    pagesSent: null,
  },
  {
    code: "CONNECTION_FAILED",
    note: "Retry leads, edit offered. The case a voice line actually produces.",
    pagesSent: 0,
  },
  {
    code: "VOICE_ANSWERED",
    note: "Edit leads: retrying calls the same person again.",
    pagesSent: 0,
  },
  {
    code: "DOCUMENT_PROCESSING_FAILED",
    note: "The only failure whose edit is the document.",
    pagesSent: 0,
  },
  {
    code: "BUSY",
    note: "Shortest message in the set.",
    pagesSent: 0,
  },
  {
    code: "PARTIAL_TRANSMISSION",
    note: "Longest message, nothing emphasized, and the page row stays.",
    pagesSent: 1,
  },
  {
    code: "DELIVERY_UNCONFIRMED",
    note: "Nothing emphasized: the recipient may already hold the document.",
    pagesSent: 2,
  },
]

export default function DeliveryPreview() {
  const [progressStep, setProgressStep] = useState(0)
  const [progressRun, setProgressRun] = useState(0)
  // Manual steps exercise the real width transition without timers, polling,
  // sessions, or provider requests. Restart models a new delivery's counters.
  const progressSnapshots = [
    null,
    fax(FAX_STATUS.QUEUED, 0, 2),
    fax(FAX_STATUS.SENDING, 0, 2),
    fax(FAX_STATUS.SENDING, 1, 2),
    fax(FAX_STATUS.FINALIZING, 2, 2),
    fax(FAX_STATUS.DELIVERED, 2, 2),
  ]

  return (
    <PreviewPage
      title="Delivery status"
      intro="Every state of card 3 after payment. The failure examples are chosen to stress the heading, where the message and the buttons compete for one row."
    >
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            onClick={() => setProgressStep((current) => current + 1)}
            disabled={progressStep === progressSnapshots.length - 1}
          >
            Next delivery stage
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setProgressStep(0)
              setProgressRun((current) => current + 1)
            }}
          >
            Restart preview
          </Button>
        </div>
        <PreviewCase
          label={`progress walkthrough — ${progressStep + 1} / ${progressSnapshots.length}`}
          note="Click Next delivery stage to follow 0% → 10% → 15% → 55% → 95% → 100%. No backend calls."
        >
          <StatusCard key={progressRun} fax={progressSnapshots[progressStep]} />
        </PreviewCase>
      </section>

      <PreviewCase
        label="delivered — confirmation email"
        note="Open the confirmation popover, enter an email, and submit to see a two-second sending state followed by success. This preview sends no email."
      >
        <StatusCard fax={fax(FAX_STATUS.DELIVERED, 2, 2)} />
      </PreviewCase>

      <PreviewCase
        label="delivered — confirmation email fails"
        note="Submit an email to preview the popover error after two seconds, then retry. No session or backend is involved."
      >
        <StatusCard
          fax={fax(FAX_STATUS.DELIVERED, 2, 2)}
          confirmationFails
        />
      </PreviewCase>

      {PROGRESS_CASES.map((example) => (
        <PreviewCase
          key={example.label}
          label={example.label}
          note={example.note}
        >
          <StatusCard fax={example.fax} />
        </PreviewCase>
      ))}

      {FAILURE_CASES.map((example) => (
        <PreviewCase
          key={example.code}
          label={`failed — ${example.code}`}
          note={example.note}
        >
          <StatusCard
            fax={{
              status: FAX_STATUS.FAILED,
              pagesSent: example.pagesSent,
              pagesSubmitted: 2,
              error: example.code,
            }}
          />
        </PreviewCase>
      ))}
    </PreviewPage>
  )
}

/**
 * The status card with the two collapsed strips beside it, exactly as the real
 * sheet renders it. Card 3 used to stand alone here, which made the open card
 * about 104px wider than it ever is in production at the same viewport — wide
 * enough to hide a heading that could not fit its own title, and the reason
 * that bug had to be found on the deployed site instead of on this page.
 */
function StatusCard({
  fax,
  confirmationFails = false,
}: {
  fax: FaxSessionFax | null
  confirmationFails?: boolean
}) {
  const [activeStep, setActiveStep] = useLocalStep(3)

  // The production popover uses this sender to preview feedback locally.
  async function previewConfirmationEmail(_email: string) {
    await new Promise((resolve) => setTimeout(resolve, 2_000))

    if (confirmationFails) {
      throw new Error("לא הצלחנו לשלוח את אישור המסירה בדוא״ל. נסו שוב.")
    }
  }

  return (
    <>
      <FlowCard
        step={1}
        activeStep={activeStep}
        title="המסמך לשליחה"
        summary="two_pages.pdf"
        icon={<FileText className="size-4" />}
        onOpen={setActiveStep}
      >
        <DocumentStep
          document={DOCUMENT}
          file={null}
          storedDocument={DOCUMENT}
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
        summary="077-4448706"
        icon={<Phone className="size-4" />}
        onOpen={setActiveStep}
      >
        <RecipientStep
          isActive={activeStep === 2}
          recipient="077-4448706"
          save={{ status: "idle" }}
          onRecipientChange={() => {}}
          onBack={() => setActiveStep(1)}
          onContinue={() => setActiveStep(3)}
        />
      </FlowCard>

      {/* `beat` stays at zero here. The sweep is driven by arriving socket
          messages, and a preview has no session behind it, so animating it
          from a timer would be showing something the page cannot know. */}
      <FlowCard
        step={3}
        activeStep={activeStep}
        title="סטטוס השליחה"
        summary="סטטוס השליחה"
        icon={<Send className="size-4" />}
        onOpen={setActiveStep}
      >
        <FaxDeliveryStatusStep
          fax={fax}
          fileSummary="two_pages.pdf"
          recipientSummary="077-4448706"
          pageCount={2}
          locale="he-IL"
          beat={0}
          retryState={{ status: "idle" }}
          isStartingNewFax={false}
          onRetry={() => {}}
          onStartNewFax={() => {}}
          onEditNumber={() => setActiveStep(2)}
          onEditDocument={() => setActiveStep(1)}
          onSendConfirmation={previewConfirmationEmail}
        />
      </FlowCard>
    </>
  )
}

function fax(
  status: FaxSessionFax["status"],
  pagesSent: number,
  pagesSubmitted: number
): FaxSessionFax {
  return { status, pagesSent, pagesSubmitted, error: null }
}
