import type {
  DashboardData,
  DashboardFax,
} from "@/shared/dashboard/dashboard.types"

const examples = [
  {
    id: "DEMO-PAID-01",
    filename: "טופס בקשה לדוגמה - signed-copy.pdf",
    delivery: "delivered",
    payment: "paid",
    hoursAgo: 1,
  },
  {
    id: "DEMO-SEND-02",
    filename: "example-fax-document-with-a-very-long-name-2026-11-25.pdf",
    delivery: "sending",
    payment: "not-due",
    hoursAgo: 2,
  },
  {
    id: "DEMO-FAIL-03",
    filename: "מסמכים לבדיקה - reference-123.pdf",
    delivery: "failed",
    payment: "not-due",
    hoursAgo: 3,
  },
  {
    id: "DEMO-CHECKOUT-04",
    filename: "application-form.pdf",
    delivery: "delivered",
    payment: "pending",
    hoursAgo: 4,
  },
  {
    id: "DEMO-UNPAID-05",
    filename: "בקשה לדוגמה.pdf",
    delivery: "delivered",
    payment: "unpaid",
    hoursAgo: 5,
  },
  {
    id: "DEMO-RETRY-06",
    filename: "two-pages-after-retry.pdf",
    delivery: "delivered",
    payment: "paid",
    hoursAgo: 6,
    retry: true,
  },
  {
    id: "DEMO-EXPIRED-07",
    filename: "old-document.pdf",
    delivery: "delivered",
    payment: "paid",
    hoursAgo: 48,
  },
  {
    id: "DEMO-PAYFAIL-08",
    filename: "payment-follow-up.pdf",
    delivery: "delivered",
    payment: "failed",
    hoursAgo: 72,
  },
  {
    id: "DEMO-DELAY-09",
    filename: "delivery-on-hold.pdf",
    delivery: "service_delayed",
    payment: "not-due",
    hoursAgo: 7,
  },
  {
    id: "DEMO-MISSING-10",
    filename: null,
    delivery: "failed",
    payment: "not-due",
    hoursAgo: 240,
  },
] satisfies (Pick<DashboardFax, "id" | "filename" | "delivery" | "payment"> & {
  hoursAgo: number
  retry?: boolean
})[]

/** Fictional records for UI previews; no sessions, payments or PDFs are fetched. */
export function createSampleDashboard(): DashboardData {
  const now = Date.now()
  const faxes = examples.map((example, index): DashboardFax => {
    const created = now - example.hoursAgo * 3_600_000
    const at = (seconds: number) =>
      new Date(created + seconds * 1000).toISOString()
    const delivered = example.delivery === "delivered"
    const failed = example.delivery === "failed"
    const paid = example.payment === "paid"
    const hasCheckout = ["paid", "pending", "failed"].includes(example.payment)
    const missing = example.filename === null
    const pagesSent = delivered ? 2 : example.delivery === "sending" ? 1 : 0
    const providerStatus = delivered ? 0 : failed ? 486 : null
    const saleId = `DEMO-SALE-${index + 1}`
    const attempts: DashboardFax["attempts"] = []

    if ("retry" in example && example.retry) {
      attempts.push({
        id: "DEMO-ATTEMPT-RETRY",
        time: at(0),
        completedAt: at(40),
        result: "Failed",
        detail: "0/2 pages · Busy",
        providerStatus: 486,
      })
    }
    attempts.push({
      id: `DEMO-ATTEMPT-${index + 1}`,
      time: at(attempts.length ? 60 : 0),
      completedAt: delivered || failed ? at(180) : null,
      result: delivered ? "Delivered" : failed ? "Failed" : "In progress",
      detail: `${pagesSent}/2 pages${failed ? " · Busy" : ""}`,
      providerStatus,
    })

    return {
      id: example.id,
      sessionId: example.id,
      createdAt: at(0),
      recipient: missing ? null : `03-555-${String(1000 + index)}`,
      filename: example.filename,
      pages: 2,
      documentPages: missing ? null : 2,
      pagesSent,
      sizeKb: missing ? null : 120 + index * 37,
      delivery: example.delivery,
      payment: example.payment,
      amount: missing ? null : 25,
      currency: "ILS",
      collectedAmount: paid ? 25 : 0,
      method: hasCheckout ? "PayMe checkout" : undefined,
      saleId: hasCheckout ? saleId : undefined,
      paidAt: paid ? at(300) : undefined,
      sessionAvailable: !missing,
      // Keep document actions offline: these fixtures have metadata only.
      documentState: missing ? "unknown" : "unavailable",
      attempts,
      payments: hasCheckout
        ? [
            {
              id: saleId,
              method: "PayMe checkout",
              amount: 25,
              currency: "ILS",
              status: paid
                ? "paid"
                : example.payment === "failed"
                  ? "failed"
                  : "pending",
              createdAt: at(200),
              updatedAt: at(300),
            },
          ]
        : [],
      activity: [
        {
          id: "submitted",
          time: at(0),
          message: "Document submitted for delivery.",
        },
        {
          id: "status",
          time: at(180),
          message: delivered
            ? "Fax delivered successfully. 2/2 pages sent."
            : failed
              ? "Delivery failed: recipient line was busy."
              : "Transmission is in progress.",
        },
        ...(paid
          ? [
              {
                id: "paid",
                time: at(300),
                message: "Payment confirmed: ILS 25.00.",
              },
            ]
          : []),
      ],
    }
  })

  return {
    faxes,
    loadedAt: new Date(now).toISOString(),
    sessionLimit: 100,
    environment: "Sample data",
  }
}
