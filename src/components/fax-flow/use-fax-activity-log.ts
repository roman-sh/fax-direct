"use client"

import { useEffect, useRef, useState } from "react"

import {
  formatFaxPageProgressMessage,
  formatFaxSnapshotMessage,
  getFaxSnapshotFingerprint,
  type FaxMessageFormatters,
} from "@/components/fax-flow/fax-status-messages"
import { observeZeroPageDelay } from "@/components/fax-flow/zero-page-delay-storage"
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
 * status card. The legacy animated log replays identical polls. The stacked
 * layout keeps those rows still. On refresh, the log starts with the current
 * authoritative snapshot. The delay
 * timer and its once-per-attempt flag are kept separately in sessionStorage.
 *
 * Page progress and status transitions are recorded independently. A provider
 * snapshot can therefore append two lines when it both advances the page count
 * and settles the fax, preserving the final page before success or failure.
 */
export function useFaxActivityLog(
  fax: FaxSessionFax | null,
  formatters: FaxMessageFormatters,
  beat = 0,
  delayScope?: string,
  replayRepeated = true,
  previewDelayReached = false
) {
  const [entries, setEntries] = useState<FaxActivityEntry[]>([])
  const [observation, setObservation] = useState<{ lastUpdatedAt: number; firstPageDelayed: boolean } | null>(null)
  const lastFingerprintRef = useRef<string | null>(null)
  const previousFaxRef = useRef<FaxSessionFax | null>(null)
  const lastBeatRef = useRef(0)
  const previewNoticeShown = useRef(false)

  useEffect(() => {
    const fingerprint = getFaxSnapshotFingerprint(fax)
    const isFreshSnapshot = beat > 0 && beat !== lastBeatRef.current
    lastBeatRef.current = beat
    const isUnchanged = lastFingerprintRef.current === fingerprint

    if (isUnchanged && !isFreshSnapshot) {
      return
    }

    const previousFax = previousFaxRef.current

    lastFingerprintRef.current = fingerprint
    previousFaxRef.current = fax

    // Settled results and the pre-submission placeholder have no heartbeat.
    if (isUnchanged && (!fax || fax.status === FAX_STATUS.DELIVERED ||
      fax.status === FAX_STATUS.FAILED)) return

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

    // A sending snapshot that advances a page already added the progress line.
    if ((!isUnchanged || replayRepeated) && !(fax?.status === FAX_STATUS.SENDING && pagesAdvanced)) {
      messages.push(formatFaxSnapshotMessage(fax, formatters))
    }

    if (isFreshSnapshot && fax) {
      const now = Date.now()
      const delay = delayScope ? observeZeroPageDelay(delayScope, fax, now) : "waiting"
      const previewDelayed = previewDelayReached && fax.pagesSent === 0 && fax.status === FAX_STATUS.SENDING
      if (delay === "started" || (previewDelayed && !previewNoticeShown.current)) {
        messages.push(String(formatters.progressStatusToMessageMap.sendingDelay.format()))
      }
      previewNoticeShown.current = previewDelayed

      if (!replayRepeated) setObservation({ lastUpdatedAt: now, firstPageDelayed: delay !== "waiting" || previewDelayed })
    }

    if (messages.length === 0) return

    const newEntries = messages.map((message) => ({
      id: nextEntryId++,
      message,
    }))

    setEntries((previous) => {
      const next = [...previous]
      for (const entry of newEntries) {
        if (next.at(-1)?.message === entry.message) {
          if (!replayRepeated) continue
          next.pop()
        }
        next.push(entry)
      }
      if (!replayRepeated && next.length === previous.length) return previous
      return next.slice(-MAX_VISIBLE_ENTRIES)
    })
  }, [fax, formatters, beat, delayScope, replayRepeated, previewDelayReached])

  return { entries, observation }
}
