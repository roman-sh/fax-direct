import type { FaxProgressStatus } from "@/shared/session/fax-session-status"

export type DeliveryStatus = FaxProgressStatus | "preparing" | "not-sent"
export type PaymentStatus = "paid" | "unpaid" | "pending" | "failed" | "not-due"

export type DashboardPayment = {
  id: string
  method: string
  amount: number
  currency: string
  status: "initiated" | "pending" | "paid" | "failed"
  createdAt: string
  updatedAt: string
}

/** One session groups its delivery attempts and checkouts to avoid duplicate totals. */
export type DashboardFax = {
  id: string
  sessionId: string
  createdAt: string
  recipient: string | null
  filename: string | null
  pages: number | null
  documentPages: number | null
  pagesSent: number | null
  sizeKb: number | null
  delivery: DeliveryStatus
  payment: PaymentStatus
  amount: number | null
  currency: string
  /** Confirmed ILS sales only; pending checkout amounts are not revenue. */
  collectedAmount: number
  method?: string
  saleId?: string
  paidAt?: string
  sessionAvailable: boolean
  documentState: "available" | "unavailable" | "not-ready" | "unknown"
  attempts: {
    id: string
    time: string
    completedAt: string | null
    result: string
    detail: string
    providerStatus: number | null
  }[]
  payments: DashboardPayment[]
  activity: { id: string; time: string; message: string }[]
}

export type DashboardData = {
  faxes: DashboardFax[]
  loadedAt: string
  sessionLimit: number
  environment: "Production" | "Development" | "Sample data"
}
