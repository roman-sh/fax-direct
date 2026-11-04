"use client"

import { useEffect, useState } from "react"

import { FaxDeliveryStatusStep } from "@/components/fax-flow/fax-delivery-status-step"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { FAX_STATUS } from "@/shared/session/fax-session-status"
import type { FaxSessionFax } from "@/shared/session/fax-session.types"

// Repeated snapshots refresh the latest message without inventing page progress.
const SNAPSHOTS: FaxSessionFax[] = [
  { status: FAX_STATUS.QUEUED, pagesSent: 0, pagesSubmitted: 2, error: null },
  { status: FAX_STATUS.SENDING, pagesSent: 0, pagesSubmitted: 2, error: null },
  { status: FAX_STATUS.SENDING, pagesSent: 0, pagesSubmitted: 2, error: null },
  { status: FAX_STATUS.SENDING, pagesSent: 0, pagesSubmitted: 2, error: null },
  { status: FAX_STATUS.SENDING, pagesSent: 1, pagesSubmitted: 2, error: null },
  { status: FAX_STATUS.SENDING, pagesSent: 1, pagesSubmitted: 2, error: null },
  { status: FAX_STATUS.SENDING, pagesSent: 1, pagesSubmitted: 2, error: null },
  { status: FAX_STATUS.FINALIZING, pagesSent: 2, pagesSubmitted: 2, error: null },
  { status: FAX_STATUS.DELIVERED, pagesSent: 2, pagesSubmitted: 2, error: null },
]

/** Real presentation components with a local clock, never a session/socket/API. */
export function HeartbeatPreview() {
  const [frame, setFrame] = useState({ stage: 0, beat: 0, run: 0 })
  const [paused, setPaused] = useState(false)
  const fax = SNAPSHOTS[frame.stage]
  const complete = frame.stage === SNAPSHOTS.length - 1

  useEffect(() => {
    if (paused || complete) return
    const timer = window.setInterval(() => {
      setFrame((current) => ({
        ...current,
        stage: Math.min(current.stage + 1, SNAPSHOTS.length - 1),
        beat: current.beat + 1,
      }))
    }, 3_000)
    return () => window.clearInterval(timer)
  }, [paused, complete])

  function restart() {
    setFrame((current) => ({ stage: 0, beat: 0, run: current.run + 1 }))
    setPaused(false)
  }

  return (
    <section id="heartbeat" className="flex scroll-mt-6 flex-col gap-4">
      <div className="flex flex-col gap-2 border-b border-border pb-3">
        <h2 className="font-mono text-sm font-semibold">Transmission log — flying letters</h2>
        <p className="text-sm text-muted-foreground">
          The same flying-letter log used in the live flow, with simulated updates every three seconds.
          Identical updates replace the latest line and replay its entrance. No fax, payment, email, or WebSocket requests are made.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant="outline" disabled={complete} onClick={() => setPaused((value) => !value)}>
            {paused ? "Resume updates" : "Pause updates"}
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={complete}
            onClick={() => setFrame((current) => ({ ...current, beat: current.beat + 1 }))}>
            Repeat same update
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={complete}
            onClick={() => setFrame((current) => ({ ...current, stage: Math.min(current.stage + 1, SNAPSHOTS.length - 1), beat: current.beat + 1 }))}>
            Next stage
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={restart}>Restart</Button>
          <span className="text-xs text-muted-foreground">
            {complete ? "Delivered — updates stopped" : paused ? "Automatic updates paused" : "Automatic updates running"}
            {` · Update ${frame.beat}`}
          </span>
        </div>
      </div>
      <Card key={frame.run} className="w-full min-w-0 max-w-2xl gap-0 py-0">
        <FaxDeliveryStatusStep
          fax={fax} beat={frame.beat} pageCount={2} locale="he-IL"
          fileSummary="two_pages.pdf" recipientSummary="03-1234567"
          retryState={{ status: "idle" }} isStartingNewFax={false}
          onRetry={restart} onStartNewFax={restart}
          onEditNumber={() => {}} onEditDocument={() => {}}
          onSendConfirmation={async () => {}}
        />
      </Card>
    </section>
  )
}
