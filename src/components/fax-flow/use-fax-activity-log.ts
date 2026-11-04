"use client"

import { useEffect, useRef, useState } from "react"

import {
  formatFaxPageProgressMessage,
  formatFaxSnapshotMessage,
  getFaxSnapshotFingerprint,
  type FaxMessageFormatters,
} from "@/components/fax-flow/fax-status-messages"
import { takeZeroPageDelayNotice } from "@/components/fax-flow/zero-page-delay-storage"
import { FAX_STATUS } from "@/shared/session/fax-session-status"
import type { FaxSessionFax } from "@/shared/session/fax-session.types"

const MAX_VISIBLE_ENTRIES = 8

export type FaxActivityEntry = {
  id: number
  message: string
}

let nextEntryId = 0

/**
 * Maintains the bounded, presentation-only activity history for the delivery
 * status card. The poller rebroadcasts identical snapshots every ten seconds;
 * a repeated fingerprint refreshes nothing visible, so no duplicate lines
 * appear. The feed is never persisted — after a refresh it reseeds from the
 * current authoritative snapshot only. The zero-page delay timer and its
 * once-per-attempt flag are kept separately in sessionStorage.
 *
 * Page progress and status transitions are recorded independently. A provider
 * snapshot can therefore append two lines when it both advances the page count
 * and settles the fax, preserving the final page before success or failure.
 */
export function useFaxActivityLog(
  fax: FaxSessionFax | null,
  formatters: FaxMessageFormatters,
  beat = 0,
  delayScope?: string
): FaxActivityEntry[] {
  const [entries, setEntries] = useState<FaxActivityEntry[]>([])
  const lastFingerprintRef = useRef<string | null>(null)
  const previousFaxRef = useRef<FaxSessionFax | null>(null)
  const lastDelayBeatRef = useRef(0)

  useEffect(() => {
    const fingerprint = getFaxSnapshotFingerprint(fax)

    if (lastFingerprintRef.current === fingerprint) {
      return
    }

    const previousFax = previousFaxRef.current

    lastFingerprintRef.current = fingerprint
    previousFaxRef.current = fax

    if (fax?.status === FAX_STATUS.FAILED && fax.error === null) {
      console.error("Invalid fax snapshot: status is 'failed' but error is null.")
    }

    const messages: string[] = []
    const previousPagesSent = previousFax?.pagesSent ?? 0
    const pagesSent = fax?.pagesSent
    // Unknown progress is not a zero-page report and adds no page-count line.
    const pagesAdvanced = pagesSent != null && pagesSent > previousPagesSent

    // Page progress and delivery state are independent facts. InterFAX may
    // report the final page in the same snapshot that confirms delivery, so
    // record the page first instead of letting the terminal status hide it.
    if (pagesAdvanced && fax) {
      messages.push(
        formatFaxPageProgressMessage(
          pagesSent,
          fax.pagesSubmitted,
          formatters
        )
      )
    }

    const statusChanged = fax?.status !== previousFax?.status

    if (!fax) {
      messages.push(formatFaxSnapshotMessage(fax, formatters))
    } else if (
      statusChanged &&
      // A progress line already communicates that transmission is underway;
      // do not duplicate it when the first sending snapshot includes a page.
      !(fax.status === FAX_STATUS.SENDING && pagesAdvanced)
    ) {
      messages.push(formatFaxSnapshotMessage(fax, formatters))
    }

    if (!messages.length) {
      return
    }

    const newEntries = messages.map((message) => ({
      id: nextEntryId++,
      message,
    }))

    setEntries((previous) =>
      [...previous, ...newEntries].slice(-MAX_VISIBLE_ENTRIES)
    )
  }, [fax, formatters])

  // Repeated identical snapshots still check elapsed time. Local edits and
  // reconnect downtime cannot trigger this: only a new socket beat can.
  useEffect(() => {
    if (!delayScope || beat <= 0 || beat === lastDelayBeatRef.current) return
    lastDelayBeatRef.current = beat
    if (!takeZeroPageDelayNotice(delayScope, fax)) return

    const entry = {
      id: nextEntryId++,
      message: String(formatters.progressStatusToMessageMap.sendingDelay.format()),
    }
    setEntries((previous) => [...previous, entry].slice(-MAX_VISIBLE_ENTRIES))
  }, [beat, fax, delayScope, formatters])

  return entries
}
