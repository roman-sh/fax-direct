import type { Metadata } from "next"
import { cache } from "react"

import { FaxSheet } from "@/components/fax-sheet"
import { SendLayoutShell } from "@/components/fax-flow/send-layout-shell"
import { getMarketConfig } from "@/server/config/market-config.service"

export const dynamic = "force-dynamic"

const getHomepageMarketConfig = cache(() => getMarketConfig("IL"))

export function generateMetadata(): Metadata {
  return {
    alternates: {
      canonical: "https://fax.direct/",
    },
    description: "פקס דיירקט — שליחת פקס אונליין בישראל מהמחשב או מהנייד, ללא הרשמה ומנוי. יומן שידור המתעדכן בזמן אמת ותשלום חד־פעמי רק לאחר אישור מסירה.",
    openGraph: {
      title: "שליחת פקס אונליין ללא הרשמה | פקס דיירקט",
      description: "פקס דיירקט — שליחת פקס אונליין בישראל מהמחשב או מהנייד, ללא הרשמה ומנוי. יומן שידור המתעדכן בזמן אמת ותשלום חד־פעמי רק לאחר אישור מסירה.",
      locale: "he_IL",
      type: "website",
    },
  }
}

export default async function Home() {
  const config = await getHomepageMarketConfig()

  return (
    <SendLayoutShell price={config.price} {...config.fax}>
      <FaxSheet
        splitLayout
        allowPayAfterDelivery={config.payment.allowPayAfterDelivery}
        locale="he-IL"
        maxFileBytes={config.fax.maxFileBytes}
        maxPages={config.fax.maxPages}
        price={config.price}
      />
    </SendLayoutShell>
  )
}
