import { FAX_STATUS } from "@/shared/session/fax-session-status"
import type { FaxSessionFax } from "@/shared/session/fax-session.types"

const STORAGE_KEY = "fax-direct:zero-page-delay:v1"
export const ZERO_PAGE_DELAY_MS = 75_000

type ZeroPageDelay = "waiting" | "started" | "active"

type DelayRecord = {
  scope: string
  firstZeroAt: number | null
  shown: boolean
  finished: boolean
}

// Keep the notice usable in this tab if browser storage is unavailable.
// Only sessionStorage survives a reload; this fallback never drives fax state.
let memory: DelayRecord | null = null

function readRecord(): DelayRecord | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return memory
    const value = JSON.parse(raw) as Partial<DelayRecord> | null
    if (value && typeof value.scope === "string" &&
      (value.firstZeroAt === null || (typeof value.firstZeroAt === "number" &&
        Number.isFinite(value.firstZeroAt) && value.firstZeroAt >= 0)) &&
      typeof value.shown === "boolean" && typeof value.finished === "boolean") {
      return value as DelayRecord
    }
  } catch {
    return memory
  }
  return null
}

function writeRecord(record: DelayRecord) {
  memory = record
  try { window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(record)) } catch { /* Tab-memory fallback. */ }
}

/** Called before a new send/retry, and after starting a fresh fax session. */
export function resetZeroPageDelay() {
  memory = null
  try { window.sessionStorage.removeItem(STORAGE_KEY) } catch { /* Storage is optional. */ }
}

/** Check only on a fresh WebSocket snapshot, never on a timer or stale render. */
export function observeZeroPageDelay(
  scope: string,
  fax: FaxSessionFax | null,
  now = Date.now()
): ZeroPageDelay {
  if (!fax) return "waiting"
  if (fax.status === FAX_STATUS.DELIVERED || fax.status === FAX_STATUS.FAILED) {
    resetZeroPageDelay()
    return "waiting"
  }
  const stored = readRecord()
  const record: DelayRecord = stored?.scope === scope
    ? stored
    : { scope, firstZeroAt: null, shown: false, finished: false }

  if (fax.pagesSent !== null && fax.pagesSent > 0) {
    if (!record.finished) writeRecord({ ...record, finished: true })
    return "waiting"
  }

  const isActive = fax.status === FAX_STATUS.QUEUED ||
    fax.status === FAX_STATUS.SENDING || fax.status === FAX_STATUS.SERVICE_DELAYED
  if (!isActive || fax.pagesSent !== 0 || record.finished) return "waiting"
  if (record.shown) return "active"

  if (record.firstZeroAt === null || record.firstZeroAt > now) {
    writeRecord({ ...record, firstZeroAt: now })
    return "waiting"
  }
  if (now - record.firstZeroAt < ZERO_PAGE_DELAY_MS) return "waiting"

  writeRecord({ ...record, shown: true })
  return "started"
}
