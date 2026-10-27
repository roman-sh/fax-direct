import { parsePhoneNumberWithError } from "libphonenumber-js/max"

import { deliveryConfirmationLogo } from "@/server/fax/delivery-confirmation-logo.generated"
import type { InterfaxFax } from "@/server/fax/interfax.schema"

const PRINT_STYLES = `
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  html { color-scheme: light; }
  body {
    margin: 0; background: white; color: #111;
    font-family: Arial, sans-serif; font-size: 14px; line-height: 1.6;
  }
  .sheet {
    width: 100%; max-width: 210mm; min-height: 297mm; margin: 0 auto;
    padding: 20mm;
  }
  .header {
    display: flex; justify-content: space-between; align-items: center;
    gap: 24px; padding-bottom: 16px; border-bottom: 1px solid #aaa;
  }
  .logo { width: 110px; height: auto; }
  .site-address { font-size: 12px; color: #555; }
  h1 { margin: 28px 0 22px; font-size: 22px; font-weight: 700; }
  table { width: 100%; border-collapse: collapse; border-top: 1px solid #aaa; }
  th, td { padding: 10px 0; border-bottom: 1px solid #ddd; text-align: right; vertical-align: top; }
  th { width: 48%; padding-left: 16px; font-weight: 400; }
  td { font-variant-numeric: tabular-nums; }
  tr { break-inside: avoid; }
  .timezone { margin: 10px 0 0; font-size: 12px; color: #555; }
  .provider-note { margin: 22px 0 0; font-size: 12px; color: #555; }
  @media print {
    .sheet { width: 210mm; max-width: none; }
  }
  @media screen and (max-width: 600px) {
    .sheet { padding: 28px 22px; min-height: 100dvh; }
    th, td { font-size: 13px; }
  }
`

const ISRAEL_DATE_TIME = new Intl.DateTimeFormat("he-IL", {
  timeZone: "Asia/Jerusalem",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
})

const EMAIL_CELL_STYLE = {
  padding: "10px 0",
  borderBottom: "1px solid #ddd",
  textAlign: "right",
  verticalAlign: "top",
} as const

const EMAIL_LABEL_STYLE = {
  ...EMAIL_CELL_STYLE,
  width: "48%",
  paddingLeft: 16,
  fontWeight: 400,
} as const

export type DeliveryConfirmationOptions = {
  format?: "print" | "email"
  logoSrc?: string
}

type DeliveryConfirmationProps = DeliveryConfirmationOptions & {
  fax: InterfaxFax
}

/** Shares delivery details between print and email layouts. */
export function DeliveryConfirmation({
  fax,
  format = "print",
  logoSrc = deliveryConfirmationLogo,
}: DeliveryConfirmationProps) {
  const isEmail = format === "email"
  const Container = isEmail ? "div" : "main"

  // InterFAX uses 00 for the international prefix; the phone library expects +.
  const destination = parsePhoneNumberWithError(
    fax.destinationFax.replace(/^00/, "+"),
    "IL"
  ).formatNational()

  // InterFAX returns UTC without a zone suffix. Z avoids using server-local time.
  const submittedAt = ISRAEL_DATE_TIME.format(new Date(`${fax.submitTime}Z`))
  const completedAt = ISRAEL_DATE_TIME.format(new Date(`${fax.completionTime}Z`))

  return (
    <html lang="he" dir="rtl">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="robots" content="noindex, nofollow" />
        <title>{`אישור מסירת פקס — ${fax.id} | Fax Direct`}</title>
        {isEmail ? null : <style>{PRINT_STYLES}</style>}
      </head>
      <body>
        {/* Email clients embed the body in their own document. Keep direction
            and layout on this content wrapper and inline on important elements. */}
        <Container
          className="sheet"
          dir="rtl"
          style={isEmail ? {
            direction: "rtl",
            textAlign: "right",
            fontFamily: "Arial, sans-serif",
            fontSize: 14,
            lineHeight: 1.6,
            color: "#111",
            backgroundColor: "#fff",
            maxWidth: 720,
            margin: "0 auto",
            padding: 24,
          } : undefined}
        >
          <header
            className="header"
            style={isEmail ? {
              textAlign: "right",
              paddingBottom: 16,
              borderBottom: "1px solid #aaa",
            } : undefined}
          >
            {isEmail ? (
              // A presentation table keeps the link and logo at opposite edges in email clients.
              <table role="presentation" dir="ltr" width="100%" style={{ width: "100%", borderCollapse: "collapse" }}>
                <tbody>
                  <tr>
                    <td align="left" style={{ padding: "0 16px 0 0", textAlign: "left", verticalAlign: "middle" }}>
                      <a href="https://fax.direct" style={{ fontSize: 12, color: "#555", textDecoration: "underline" }}>
                        https://fax.direct
                      </a>
                    </td>
                    <td align="right" style={{ padding: 0, textAlign: "right", verticalAlign: "middle" }}>
                      <img
                        className="logo"
                        src={logoSrc}
                        alt="fax.direct"
                        width="150"
                        height="48"
                        style={{ display: "block", width: 150, height: "auto", marginLeft: "auto" }}
                      />
                    </td>
                  </tr>
                </tbody>
              </table>
            ) : (
              <>
                <img className="logo" src={logoSrc} alt="fax.direct" width="491" height="156" />
                <span className="site-address" dir="ltr">fax.direct</span>
              </>
            )}
          </header>

          <h1
            dir="rtl"
            style={isEmail ? { textAlign: "right", margin: "28px 0 22px", fontSize: 22, fontWeight: 700 } : undefined}
          >
            אישור מסירת פקס
          </h1>

          <section aria-label="פרטי המסירה">
            <table
              aria-label="נתוני המסירה"
              dir="rtl"
              style={isEmail ? { width: "100%", borderCollapse: "collapse", borderTop: "1px solid #aaa" } : undefined}
            >
              <tbody>
                <tr>
                  <th scope="row" style={isEmail ? EMAIL_LABEL_STYLE : undefined}>תוצאת השליחה</th>
                  <td style={isEmail ? EMAIL_CELL_STYLE : undefined}><strong>נמסר בהצלחה</strong></td>
                </tr>
                <tr>
                  <th scope="row" style={isEmail ? EMAIL_LABEL_STYLE : undefined}>מספר הפקס של הנמען</th>
                  <td style={isEmail ? EMAIL_CELL_STYLE : undefined}><bdi dir="ltr">{destination}</bdi></td>
                </tr>
                <tr>
                  <th scope="row" style={isEmail ? EMAIL_LABEL_STYLE : undefined}>מועד הגשת הפקס לשליחה</th>
                  <td style={isEmail ? EMAIL_CELL_STYLE : undefined}><bdi dir="ltr">{submittedAt}</bdi></td>
                </tr>
                <tr>
                  <th scope="row" style={isEmail ? EMAIL_LABEL_STYLE : undefined}>מועד השלמת המסירה</th>
                  <td style={isEmail ? EMAIL_CELL_STYLE : undefined}><bdi dir="ltr">{completedAt}</bdi></td>
                </tr>
                <tr>
                  <th scope="row" style={isEmail ? EMAIL_LABEL_STYLE : undefined}>מספר עמודים שנמסרו</th>
                  <td style={isEmail ? EMAIL_CELL_STYLE : undefined}>{fax.pagesSent}</td>
                </tr>
                <tr>
                  <th scope="row" style={isEmail ? EMAIL_LABEL_STYLE : undefined}>
                    מזהה משלוח ב־<span dir="ltr" style={{ display: "inline-block" }}>InterFAX</span>
                  </th>
                  <td style={isEmail ? EMAIL_CELL_STYLE : undefined}><bdi dir="ltr">{fax.id}</bdi></td>
                </tr>
              </tbody>
            </table>
            <p
              className="timezone"
              style={isEmail ? { margin: "10px 0 0", fontSize: 12, color: "#555" } : undefined}
            >
              כל המועדים מוצגים לפי שעון ישראל.
            </p>
          </section>

          <footer>
            <p
              className="provider-note"
              style={isEmail ? { margin: "22px 0 0", fontSize: 12, color: "#555" } : undefined}
            >
              אישור זה הופק על ידי <span dir="ltr" style={{ display: "inline-block" }}>Fax Direct</span> על בסיס נתוני המסירה של <span dir="ltr" style={{ display: "inline-block" }}>InterFAX</span>.
            </p>
          </footer>
        </Container>
      </body>
    </html>
  )
}
