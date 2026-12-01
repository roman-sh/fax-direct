import { Info } from "lucide-react"
import Image from "next/image"
import type { ReactNode } from "react"

import { AppBar } from "@/components/app-bar"
import { HowItWorks } from "@/components/how-it-works"
import { SiteFooter } from "@/components/site-footer"
import { WhyChooseUs } from "@/components/why-choose-us"
import type { FaxSessionQuote } from "@/shared/session/fax-session.types"

export function SendLayoutShell({
  children,
  price,
  maxPages,
  maxFileBytes,
}: {
  children: ReactNode
  price: FaxSessionQuote
  maxPages: number
  maxFileBytes: number
}) {
  return (
    <div className="flex min-h-dvh flex-col lg:grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:grid-rows-[auto_1fr_auto]">
      <div className="relative z-10 lg:col-start-1 lg:row-start-1">
        <AppBar information={{
          "why-us": <WhyChooseUs inPopover />,
          pricing: <HowItWorks price={price} />,
          faq: { price, maxPages, maxFileBytes },
        }} />
      </div>
      <main id="send-fax" className="flex-1 px-4 pt-4 pb-6 sm:px-8 sm:pt-5 sm:pb-10 lg:col-start-1 lg:row-start-2">
        <div className="mx-auto flex w-full max-w-[700px] flex-col gap-8">
          <div className="flex flex-col items-start sm:flex-row sm:items-baseline sm:gap-4">
            <h1 className="text-2xl font-bold sm:text-3xl">שליחת פקס</h1>
            <div className="flex items-center text-sm text-muted-foreground">
              <span>תשלום חד־פעמי לאחר המסירה</span>
              <a
                href="#payment-faq"
                aria-label="פרטי תשלום"
                aria-haspopup="dialog"
                className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                <Info aria-hidden="true" className="fax-payment-info-icon size-4" />
              </a>
            </div>
          </div>
          {children}
        </div>
      </main>
      <aside
        aria-hidden="true"
        className="sticky top-0 hidden h-dvh items-end justify-center overflow-hidden bg-linear-to-b from-[#ffde63] to-[#ffeca2] pb-[8vh] lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:flex"
      >
        <Image
          src="/symbol.svg"
          width={320}
          height={320}
          alt=""
          className="h-auto w-[60%] max-w-80"
        />
      </aside>
      <div className="lg:col-start-1 lg:row-start-3">
        <SiteFooter />
      </div>
    </div>
  )
}
