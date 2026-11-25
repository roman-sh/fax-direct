"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Dialog } from "@base-ui/react/dialog"
import {
  ArrowDownUp,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleX,
  Clock3,
  CreditCard,
  FileText,
  Inbox,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  Phone,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  X,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { DashboardDocumentPreview } from "./dashboard-document-preview"
import type {
  DashboardData,
  DashboardFax,
  DeliveryStatus,
  PaymentStatus,
} from "@/shared/dashboard/dashboard.types"

type Filter = "all" | "sending" | "delivered" | "failed" | "unpaid" | "paid"
const deliveryLabels: Record<DeliveryStatus, string> = {
  delivered: "Delivered",
  sending: "Sending",
  failed: "Failed",
  preparing: "Preparing",
  queued: "Queued",
  finalizing: "Finalizing",
  service_delayed: "Delayed",
  "not-sent": "Not sent",
}
const paymentLabels: Record<PaymentStatus, string> = {
  paid: "Paid",
  unpaid: "Unpaid",
  pending: "Checkout created",
  "not-due": "Not due",
  failed: "Checkout failed",
}
const filters: { id: Filter; label: string }[] = [
  { id: "all", label: "All faxes" },
  { id: "sending", label: "In progress" },
  { id: "delivered", label: "Delivered" },
  { id: "failed", label: "Failed" },
  { id: "unpaid", label: "Needs payment" },
  { id: "paid", label: "Paid" },
]
const timeFormat = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jerusalem",
})
const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "Asia/Jerusalem",
})
const money = (amount: number | null, currency = "ILS") =>
  amount === null
    ? "—"
    : new Intl.NumberFormat("en-IL", { style: "currency", currency }).format(
        amount
      )
const time = (value: string) => timeFormat.format(new Date(value))
const date = (value: string) => dateFormat.format(new Date(value))
const needsPayment = (fax: DashboardFax) =>
  fax.delivery === "delivered" && fax.payment !== "paid"
function matches(fax: DashboardFax, filter: Filter) {
  switch (filter) {
    case "all":
      return true
    case "unpaid":
      return needsPayment(fax)
    case "paid":
      return fax.payment === "paid"
    case "sending":
      return [
        "sending",
        "preparing",
        "queued",
        "finalizing",
        "service_delayed",
      ].includes(fax.delivery)
    default:
      return fax.delivery === filter
  }
}

function StatusBadge({
  status,
  children,
}: {
  status: string
  children: React.ReactNode
}) {
  return (
    <span className={cn("dash-badge", `dash-badge-${status}`)}>{children}</span>
  )
}

/** Displays server-loaded session records; refresh requests a fresh server render. */
export function FaxDashboard({ data }: { data: DashboardData }) {
  const { faxes, loadedAt, sessionLimit, environment } = data
  const router = useRouter()
  const [refreshing, startRefresh] = useTransition()
  const [filter, setFilter] = useState<Filter>("all")
  const [query, setQuery] = useState("")
  const [period, setPeriod] = useState("all")
  const [oldestFirst, setOldestFirst] = useState(false)
  const [page, setPage] = useState(0)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = faxes.find((fax) => fax.id === selectedId) ?? null
  const inPeriod = faxes.filter(
    (fax) =>
      period === "all" ||
      Date.parse(fax.createdAt) >=
        Date.parse(loadedAt) - Number(period) * 86_400_000
  )
  const visible = inPeriod
    .filter(
      (fax) =>
        matches(fax, filter) &&
        `${fax.id} ${fax.sessionId} ${fax.recipient} ${fax.filename}`
          .toLocaleLowerCase()
          .includes(query.trim().toLocaleLowerCase())
    )
    .sort(
      (a, b) => (oldestFirst ? 1 : -1) * a.createdAt.localeCompare(b.createdAt)
    )
  const pageSize = 6
  const pageCount = Math.max(1, Math.ceil(visible.length / pageSize))
  const currentPage = Math.min(page, pageCount - 1)
  const pageFaxes = visible.slice(
    currentPage * pageSize,
    (currentPage + 1) * pageSize
  )
  const paid = inPeriod.filter((fax) => fax.payment === "paid")
  const unpaid = inPeriod.filter(needsPayment)
  const changeFilter = (next: Filter) => {
    setFilter(next)
    setPage(0)
    setSidebarOpen(false)
  }
  const metrics = [
    {
      label: "Fax sessions",
      value: String(inPeriod.length),
      detail: "With a transmission or checkout",
      icon: Send,
      tone: "blue",
      filter: "all" as Filter,
    },
    {
      label: "Delivered",
      value: String(
        inPeriod.filter((fax) => fax.delivery === "delivered").length
      ),
      detail: "Confirmed by the provider",
      icon: CheckCheck,
      tone: "green",
      filter: "delivered" as Filter,
    },
    {
      label: "Collected",
      value: money(inPeriod.reduce((sum, fax) => sum + fax.collectedAmount, 0)),
      detail: `${paid.length} paid sessions · ILS`,
      icon: CreditCard,
      tone: "violet",
      filter: "paid" as Filter,
    },
    {
      label: "Awaiting payment",
      value:
        unpaid.length && unpaid.every((fax) => fax.amount === null)
          ? "—"
          : money(
              unpaid.reduce(
                (sum, fax) =>
                  sum + (fax.currency === "ILS" ? (fax.amount ?? 0) : 0),
                0
              )
            ),
      detail: `${unpaid.length} delivered, not yet paid${unpaid.some((fax) => fax.amount === null) ? " · Some amounts unavailable" : ""}`,
      icon: Clock3,
      tone: "amber",
      filter: "unpaid" as Filter,
    },
  ]

  return (
    <div
      className="fax-dashboard"
      dir="ltr"
      lang="en"
      onKeyDown={(event) => {
        if (event.key === "Escape") setSidebarOpen(false)
      }}
    >
      {sidebarOpen && (
        <button
          aria-label="Close navigation"
          className="dash-nav-backdrop"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <aside className={cn("dash-sidebar", sidebarOpen && "dash-sidebar-open")}>
        <a href="/dashboard" className="dash-logo">
          <img src="/symbol.svg" alt="" width="32" height="32" />
          <span>fax.direct</span>
        </a>
        <div className="dash-workspace">
          <span className="dash-avatar">
            <LayoutDashboard size={18} />
          </span>
          <div>
            <strong>Operations</strong>
            <small>Owner dashboard</small>
          </div>
          <span className="dash-preview-dot" />
        </div>
        <p className="dash-nav-label">WORKSPACE</p>
        <nav aria-label="Dashboard views">
          {[
            { id: "all" as Filter, label: "All faxes", icon: Inbox },
            {
              id: "unpaid" as Filter,
              label: "Needs payment",
              icon: CreditCard,
            },
            {
              id: "failed" as Filter,
              label: "Failed deliveries",
              icon: CircleX,
            },
            { id: "sending" as Filter, label: "In progress", icon: Clock3 },
          ].map((item) => (
            <button
              key={item.id}
              className={cn(
                "dash-nav-item",
                filter === item.id && "dash-nav-active"
              )}
              aria-current={filter === item.id ? "page" : undefined}
              onClick={() => changeFilter(item.id)}
            >
              <item.icon size={19} />
              <span>{item.label}</span>
              <small>
                {inPeriod.filter((fax) => matches(fax, item.id)).length}
              </small>
            </button>
          ))}
        </nav>
        <div className="dash-sidebar-note">
          <ShieldCheck size={20} />
          <strong>Read-only workspace</strong>
          <p>
            Inspect delivery and payments. Documents are available while
            retained in storage.
          </p>
        </div>
        <div className="dash-owner">
          <span className="dash-avatar">RS</span>
          <div>
            <strong>Roman</strong>
            <small>Owner</small>
          </div>
        </div>
      </aside>

      <div className="dash-main">
        <header className="dash-topbar">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              aria-label="Open navigation"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={20} />
            </Button>
            <PanelLeftClose
              size={19}
              className="hidden text-neutral-400 lg:block"
            />
            <span className="text-neutral-300">/</span>
            <span>Workspace</span>
            <span className="text-neutral-300">/</span>
            <strong>Faxes</strong>
          </div>
          <span className="dash-preview-label">{environment}</span>
        </header>
        <main className="dash-content">
          <div className="dash-heading">
            <div>
              <p className="dash-eyebrow">FAX OPERATIONS</p>
              <h1>Every fax, in one place.</h1>
              <p>
                Follow delivery, inspect documents, and keep track of payments.
              </p>
            </div>
            <div className="dash-heading-actions">
              <label className="dash-period">
                <Clock3 size={17} />
                <select
                  aria-label="Date range"
                  value={period}
                  onChange={(event) => {
                    setPeriod(event.target.value)
                    setPage(0)
                  }}
                >
                  <option value="all">Latest {sessionLimit} sessions</option>
                  <option value="1">Last 24 hours</option>
                  <option value="7">Last 7 days</option>
                  <option value="30">Last 30 days</option>
                </select>
              </label>
              <Button
                variant="outline"
                disabled={refreshing}
                onClick={() => startRefresh(() => router.refresh())}
              >
                <RefreshCw
                  size={16}
                  className={refreshing ? "animate-spin" : undefined}
                />
                {refreshing ? "Refreshing…" : "Refresh"}
              </Button>
            </div>
          </div>

          <section className="dash-metrics" aria-label="Overview">
            {metrics.map((metric) => (
              <button
                className="dash-metric"
                key={metric.label}
                onClick={() => changeFilter(metric.filter)}
              >
                <div className="dash-metric-top">
                  <span>{metric.label}</span>
                  <span
                    className={cn(
                      "dash-metric-icon",
                      `dash-tone-${metric.tone}`
                    )}
                  >
                    <metric.icon size={20} />
                  </span>
                </div>
                <strong>{metric.value}</strong>
                <p>{metric.detail}</p>
              </button>
            ))}
          </section>

          <section className="dash-table-card" aria-labelledby="fax-list-title">
            <div className="dash-table-heading">
              <div>
                <h2 id="fax-list-title">Fax activity</h2>
                <p>One row per session, including its retries and checkouts.</p>
              </div>
              <span className="dash-record-count">
                {inPeriod.length} records
              </span>
            </div>
            <div
              className="dash-tabs"
              role="group"
              aria-label="Delivery filters"
            >
              {filters.map((item) => (
                <button
                  key={item.id}
                  aria-pressed={filter === item.id}
                  className={cn(
                    "dash-tab",
                    filter === item.id && "dash-tab-active"
                  )}
                  onClick={() => changeFilter(item.id)}
                >
                  {item.label}
                  <span>
                    {inPeriod.filter((fax) => matches(fax, item.id)).length}
                  </span>
                </button>
              ))}
            </div>
            <div className="dash-table-tools">
              <div className="dash-search">
                <Search size={18} />
                <Input
                  aria-label="Search faxes"
                  placeholder="Search number, document, or ID…"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value)
                    setPage(0)
                  }}
                />
                {query && (
                  <button
                    aria-label="Clear search"
                    onClick={() => {
                      setQuery("")
                      setPage(0)
                    }}
                  >
                    <X size={16} />
                  </button>
                )}
              </div>
              <Button
                variant="outline"
                className="dash-sort"
                onClick={() => {
                  setOldestFirst(!oldestFirst)
                  setPage(0)
                }}
              >
                <ArrowDownUp size={16} />
                {oldestFirst ? "Oldest first" : "Newest first"}
              </Button>
            </div>
            <div className="dash-table-scroll">
              <table className="dash-table">
                <thead>
                  <tr>
                    <th>Session / first recorded</th>
                    <th>Recipient</th>
                    <th>Document</th>
                    <th>Delivery</th>
                    <th>Payment</th>
                    <th>Amount</th>
                    <th>
                      <span className="sr-only">Details</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pageFaxes.map((fax) => (
                    <tr
                      key={fax.id}
                      onClick={(event) => {
                        // Selecting text for copying must leave the row closed.
                        // Buttons keep their own click and keyboard behavior.
                        if (
                          window.getSelection()?.isCollapsed === false ||
                          (event.target instanceof Element &&
                            event.target.closest("button, a"))
                        )
                          return
                        setSelectedId(fax.id)
                      }}
                    >
                      <td>
                        <span className="dash-id" title={fax.id}>
                          {fax.id}
                        </span>
                        <small>
                          {date(fax.createdAt)} · {time(fax.createdAt)}
                        </small>
                      </td>
                      <td>
                        <span className="font-mono text-[13px] whitespace-nowrap">
                          {fax.recipient ?? "Unavailable"}
                        </span>
                      </td>
                      <td>
                        <div className="dash-document-cell">
                          <span className="dash-file-icon">
                            <FileText size={20} />
                          </span>
                          <div className="min-w-0">
                            <bdi
                              dir="ltr"
                              className="dash-filename"
                              title={fax.filename ?? undefined}
                            >
                              {fax.filename ?? "Document details unavailable"}
                            </bdi>
                            <small>
                              {fax.documentPages ?? fax.pages ?? "—"}{" "}
                              {(fax.documentPages ?? fax.pages) === 1
                                ? "page"
                                : "pages"}
                              {fax.sizeKb !== null && ` · ${fax.sizeKb} KB`}
                              {fax.documentState === "unavailable" &&
                                " · File unavailable"}
                            </small>
                          </div>
                        </div>
                      </td>
                      <td>
                        <StatusBadge status={fax.delivery}>
                          {deliveryLabels[fax.delivery]}
                        </StatusBadge>
                        <small>
                          {fax.pagesSent ?? "—"} / {fax.pages ?? "—"} pages sent
                        </small>
                      </td>
                      <td>
                        <StatusBadge status={fax.payment}>
                          {paymentLabels[fax.payment]}
                        </StatusBadge>
                        <small>
                          {fax.method ??
                            (fax.payment === "not-due"
                              ? "After delivery"
                              : "Payment after delivery")}
                        </small>
                      </td>
                      <td className="dash-amount">
                        {money(fax.amount, fax.currency)}
                      </td>
                      <td>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`View ${fax.id}`}
                          onClick={() => setSelectedId(fax.id)}
                        >
                          <ChevronRight size={18} />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {visible.length === 0 && (
                <div className="dash-empty">
                  <Search size={28} />
                  <strong>No faxes found</strong>
                  <p>
                    {faxes.length
                      ? "Try a different number, document name, or status."
                      : "Sessions appear after a transmission is submitted or a checkout is created."}
                  </p>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setQuery("")
                      changeFilter("all")
                      setPeriod("all")
                    }}
                  >
                    Clear filters
                  </Button>
                </div>
              )}
            </div>
            <footer className="dash-table-footer">
              <p>
                {visible.length
                  ? `${currentPage * pageSize + 1}–${Math.min((currentPage + 1) * pageSize, visible.length)} of ${visible.length} sessions`
                  : "0 faxes"}
              </p>
              <div>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Previous page"
                  disabled={currentPage === 0}
                  onClick={() => setPage(currentPage - 1)}
                >
                  <ChevronLeft size={17} />
                </Button>
                <span>
                  Page {currentPage + 1} of {pageCount}
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Next page"
                  disabled={currentPage + 1 >= pageCount}
                  onClick={() => setPage(currentPage + 1)}
                >
                  <ChevronRight size={17} />
                </Button>
              </div>
            </footer>
          </section>
          <p className="dash-preview-caption">
            Latest {sessionLimit} sessions with recorded activity · Updated{" "}
            {date(loadedAt)}, {time(loadedAt)} (Israel time).
            {faxes.some(
              (fax) => !fax.sessionAvailable || fax.documentState === "unknown"
            ) && " Some current session or document details are unavailable."}
          </p>
        </main>
      </div>
      <Dialog.Root
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null)
        }}
      >
        <Dialog.Portal>
          <Dialog.Backdrop className="dash-detail-backdrop" />
          <Dialog.Popup
            className="fax-dashboard dash-detail"
            dir="ltr"
            lang="en"
          >
            {selected && <FaxDetail key={selected.id} fax={selected} />}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  )
}

function FaxDetail({ fax }: { fax: DashboardFax }) {
  const [showDocument, setShowDocument] = useState(false)
  return (
    <>
      <header className="dash-detail-header">
        <div>
          <p className="dash-eyebrow">SESSION DETAILS</p>
          <Dialog.Title>{fax.id}</Dialog.Title>
          <Dialog.Description>
            First recorded {date(fax.createdAt)} at {time(fax.createdAt)} ·
            Israel time
          </Dialog.Description>
        </div>
        <Dialog.Close
          render={
            <Button variant="ghost" size="icon" aria-label="Close details" />
          }
        >
          <X size={20} />
        </Dialog.Close>
      </header>
      <div className="dash-detail-body">
        <div className="dash-detail-summary">
          <span
            className={cn(
              "dash-metric-icon",
              fax.delivery === "failed" ? "dash-tone-red" : "dash-tone-green"
            )}
          >
            {fax.delivery === "delivered" ? (
              <CircleCheck size={25} />
            ) : fax.delivery === "failed" ? (
              <CircleX size={25} />
            ) : (
              <Clock3 size={25} />
            )}
          </span>
          <div>
            <h2>{deliveryLabels[fax.delivery]}</h2>
            <p>
              {fax.pagesSent ?? "—"} of {fax.pages ?? "—"} pages sent
              {fax.attempts.length > 1 && ` · ${fax.attempts.length} attempts`}
            </p>
          </div>
          <StatusBadge status={fax.payment}>
            {paymentLabels[fax.payment]}
          </StatusBadge>
        </div>
        <section className="dash-detail-section">
          <h3>Current recipient & document</h3>
          <div className="dash-detail-recipient">
            <Phone size={18} />
            <strong className="font-mono">
              {fax.recipient ?? "Unavailable"}
            </strong>
          </div>
          <div className="dash-detail-document">
            <FileText size={22} />
            <div>
              <bdi dir="ltr" className="dash-filename">
                {fax.filename ?? "Document details unavailable"}
              </bdi>
              <small>
                {fax.documentPages ?? fax.pages ?? "—"}{" "}
                {(fax.documentPages ?? fax.pages) === 1 ? "page" : "pages"}
                {fax.sizeKb !== null && ` · ${fax.sizeKb} KB`}
              </small>
            </div>
          </div>
          {fax.documentState === "available" ? (
            <>
              <Button
                variant="outline"
                onClick={() => setShowDocument(!showDocument)}
              >
                <FileText size={16} />
                {showDocument ? "Hide document" : "View document"}
              </Button>
              <p className="dash-retention">
                Documents are available during the 24-hour retention window.
              </p>
            </>
          ) : (
            <div className="dash-expired">
              <Clock3 size={18} />
              <div>
                <strong>
                  {fax.documentState === "unavailable"
                    ? "Document unavailable"
                    : fax.documentState === "not-ready"
                      ? "No prepared PDF"
                      : "Document lookup unavailable"}
                </strong>
                <p>
                  {fax.documentState === "unavailable"
                    ? "The file is no longer in storage. Delivery and payment history remain available."
                    : fax.documentState === "not-ready"
                      ? "There is no prepared PDF available in the current session."
                      : "Refresh the dashboard to try loading the current document again."}
                </p>
              </div>
            </div>
          )}
          {showDocument && fax.documentState === "available" && (
            <DashboardDocumentPreview
              sessionId={fax.sessionId}
              filename={fax.filename}
              pages={fax.documentPages}
            />
          )}
          <p className="dash-retention">
            Recipient and document details reflect the current session, not
            historical snapshots.
          </p>
        </section>
        <section className="dash-detail-section">
          <div className="dash-section-heading">
            <h3>Payment</h3>
            <strong>{money(fax.amount, fax.currency)}</strong>
          </div>
          <dl className="dash-details-grid">
            <div>
              <dt>Status</dt>
              <dd>{paymentLabels[fax.payment]}</dd>
            </div>
            <div>
              <dt>Checkout method</dt>
              <dd>{fax.method ?? "—"}</dd>
            </div>
            <div>
              <dt>Payment reference</dt>
              <dd className="font-mono text-xs">
                {fax.saleId ?? "No checkout created"}
              </dd>
            </div>
            <div>
              <dt>Paid at</dt>
              <dd>
                {fax.paidAt ? `${date(fax.paidAt)}, ${time(fax.paidAt)}` : "—"}
              </dd>
            </div>
          </dl>
          {needsPayment(fax) && (
            <p className="dash-payment-note">
              Delivered successfully. Payment has not been confirmed.
            </p>
          )}
          {fax.payments.length > 0 && (
            <div className="dash-payment-history">
              <h4>Recorded checkouts</h4>
              {fax.payments.map((sale) => (
                <div className="dash-sale" key={sale.id}>
                  <div>
                    <strong>{sale.method}</strong>
                    <span>{money(sale.amount, sale.currency)}</span>
                  </div>
                  <div>
                    <StatusBadge status={sale.status}>
                      {sale.status}
                    </StatusBadge>
                    <time>
                      {date(sale.createdAt)}, {time(sale.createdAt)}
                    </time>
                  </div>
                  <small className="font-mono">{sale.id}</small>
                </div>
              ))}
            </div>
          )}
        </section>
        <section className="dash-detail-section">
          <h3>
            Delivery attempts{" "}
            <span className="dash-record-count">{fax.attempts.length}</span>
          </h3>
          {fax.attempts.length ? (
            fax.attempts.map((attempt) => (
              <div className="dash-attempt" key={attempt.id}>
                <span
                  className={cn(
                    "dash-attempt-icon",
                    attempt.result === "Failed" && "dash-attempt-failed"
                  )}
                >
                  {attempt.result === "Failed" ? (
                    <CircleX size={18} />
                  ) : (
                    <Send size={18} />
                  )}
                </span>
                <div>
                  <strong>
                    {attempt.result}
                    <time>{time(attempt.time)}</time>
                  </strong>
                  <p>{attempt.detail}</p>
                  <small className="font-mono">
                    {attempt.id} · Provider status:{" "}
                    {attempt.providerStatus ?? "Awaiting update"}
                  </small>
                  {attempt.completedAt && (
                    <small>Provider completion: {attempt.completedAt}</small>
                  )}
                </div>
              </div>
            ))
          ) : (
            <p className="dash-retention">
              No transmission has been recorded for this session.
            </p>
          )}
        </section>
        <section className="dash-detail-section">
          <h3>Recorded activity</h3>
          <ol className="dash-activity">
            {fax.activity.map((event) => (
              <li key={event.id}>
                <time>
                  {date(event.time)}
                  <br />
                  {time(event.time)}
                </time>
                <span>{event.message}</span>
              </li>
            ))}
          </ol>
          <p className="dash-retention">
            Submission, latest provider updates, and payment events retained in
            D1.
          </p>
        </section>
        <section className="dash-detail-section">
          <h3>Session</h3>
          <dl className="dash-details-grid">
            <div>
              <dt>Session reference</dt>
              <dd className="font-mono text-xs">{fax.sessionId}</dd>
            </div>
          </dl>
        </section>
      </div>
    </>
  )
}
