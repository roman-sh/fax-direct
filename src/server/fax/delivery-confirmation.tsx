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

type DeliveryConfirmationProps = {
  fax: InterfaxFax
}

/** Print-ready React template; internal account and cost fields are omitted. */
export function DeliveryConfirmation({
  fax,
}: DeliveryConfirmationProps) {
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
        <style>{PRINT_STYLES}</style>
      </head>
      <body>
        <main className="sheet">
          <header className="header">
            <img className="logo" src={deliveryConfirmationLogo} alt="fax.direct" width="491" height="156" />
            <span className="site-address" dir="ltr">fax.direct</span>
          </header>

          <h1>אישור מסירת פקס</h1>

          <section aria-label="פרטי המסירה">
            <table aria-label="נתוני המסירה">
              <tbody>
                <tr>
                  <th scope="row">תוצאת השליחה</th>
                  <td><strong>נמסר בהצלחה</strong></td>
                </tr>
                <tr>
                  <th scope="row">מספר הפקס של הנמען</th>
                  <td><bdi dir="ltr">{destination}</bdi></td>
                </tr>
                <tr>
                  <th scope="row">מועד הגשת הפקס לשליחה</th>
                  <td><bdi dir="ltr">{submittedAt}</bdi></td>
                </tr>
                <tr>
                  <th scope="row">מועד השלמת המסירה</th>
                  <td><bdi dir="ltr">{completedAt}</bdi></td>
                </tr>
                <tr>
                  <th scope="row">מספר עמודים שנמסרו</th>
                  <td>{fax.pagesSent}</td>
                </tr>
                <tr>
                  <th scope="row">מזהה משלוח ב־InterFAX</th>
                  <td><bdi dir="ltr">{fax.id}</bdi></td>
                </tr>
              </tbody>
            </table>
            <p className="timezone">כל המועדים מוצגים לפי שעון ישראל.</p>
          </section>

          <footer>
            <p className="provider-note">
              אישור זה הופק על ידי Fax Direct על בסיס נתוני המסירה של InterFAX.
            </p>
          </footer>
        </main>
      </body>
    </html>
  )
}
