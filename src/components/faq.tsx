"use client"

import { Accordion } from "@base-ui/react/accordion"
import { ArrowUpLeft, Plus } from "lucide-react"
import Image from "next/image"

import { formatFaxQuote } from "@/lib/format-fax-quote"
import { ACCEPTED_DOCUMENT_FORMATS } from "@/shared/document/document-formats"
import type { FaxSessionQuote } from "@/shared/session/fax-session.types"

type FaqProps = {
  price: FaxSessionQuote
  maxPages: number
  maxFileBytes: number
}

// Original acceptance marks; keep each logo's proportions and clear space.
const paymentMethods = [
  { name: "bit", src: "/payment-methods/bit.svg", width: 28, height: 28 },
  { name: "Apple Pay", src: "/payment-methods/apple-pay.svg", width: 44, height: 28 },
  { name: "Google Pay", src: "/payment-methods/google-pay.svg", width: 69, height: 47 },
]

/** Answers stay in the rendered HTML while the accordion panels are closed. */
export function Faq({ price, maxPages, maxFileBytes }: FaqProps) {
  const maxMegabytes = new Intl.NumberFormat("he-IL", {
    maximumFractionDigits: 1,
  }).format(maxFileBytes / 1024 / 1024)

  const questions = [
    {
      id: "payment",
      question: "כמה עולה לשלוח פקס ואיך משלמים?",
      answer: (
        <>
          <p>
            עלות שליחת פקס היא <bdi dir="ltr">{formatFaxQuote(price)}</bdi>,
            בתשלום חד־פעמי לאחר קבלת אישור מסירה.
          </p>
          <p className="mt-2">ניתן לשלם בכרטיס אשראי או בארנקים דיגיטליים:</p>
          <div className="my-2 flex flex-wrap items-center gap-2">
            {paymentMethods.map(({ name, src, width, height }) => (
              <span key={name} className="flex h-12 w-18 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-white">
                <Image src={src} alt={name} width={width} height={height} />
              </span>
            ))}
          </div>
          <p>
            סליקה באמצעות{" "}
            <a
              href="https://payme.io/"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-sm text-brand underline underline-offset-4 hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
            >
              <bdi dir="ltr">PayMe</bdi>
            </a>
            .
          </p>
        </>
      ),
    },
    {
      id: "documents",
      question: "אילו קבצים אפשר לשלוח ומה מגבלת הגודל?",
      answer: (
        <>
          ניתן להעלות קבצים מסוג{" "}
          <bdi dir="ltr">
            {ACCEPTED_DOCUMENT_FORMATS.map((format) => format.toUpperCase()).join(", ")}
          </bdi>
          . מגבלת הקובץ היא {maxMegabytes} מגה־בייט ועד {maxPages} עמודים
          בשליחה אחת. קבצים שאינם PDF מומרים ל־PDF לפני השליחה, ואפשר לצפות
          במסמך המוכן ולבדוק אותו.
        </>
      ),
    },
    {
      id: "failed-delivery",
      question: "מה עושים אם השליחה נכשלת?",
      answer: (
        <>
          סיבת הכשל מוצגת באתר. אפשר לנסות שוב, או לתקן את מספר הנמען
          ולהחליף את המסמך לפני ניסיון נוסף. אם לא התקבל אישור מסירה,
          לא נדרש תשלום.
        </>
      ),
    },
  ]

  return (
    <section
      id="faq"
      aria-labelledby="faq-title"
      className="scroll-mt-8 bg-[#e4e2de] px-4 pt-6 pb-10 text-foreground sm:px-6 sm:pt-8 sm:pb-12"
    >
      <div className="mx-auto grid w-full max-w-6xl gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-12 lg:gap-16">
        <div className="self-start">
          <h2 id="faq-title" className="text-2xl leading-tight font-semibold text-balance sm:text-3xl">
            שאלות נפוצות{" "}
            <span className="md:block">על שליחת פקס</span>
          </h2>
          <div className="mt-3 flex flex-wrap items-center gap-x-2 text-sm md:mt-6 md:block">
            <p className="text-muted-foreground">לא מצאתם תשובה?</p>
            <a
              href="mailto:support@fax.direct"
              className="inline-flex min-h-11 items-center gap-2 rounded-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring md:mt-2"
            >
              כתבו לנו בדוא״ל
              <ArrowUpLeft aria-hidden="true" className="size-4" />
            </a>
          </div>
        </div>

        <Accordion.Root keepMounted className="min-w-0 divide-y divide-border/70">
          {questions.map(({ id, question, answer }, index) => (
            <Accordion.Item
              key={id}
              value={id}
              className="group/item"
            >
              <Accordion.Header>
                <Accordion.Trigger className="grid min-h-11 w-full grid-cols-[1.5rem_minmax(0,1fr)_1.5rem] items-center gap-3 rounded-sm py-3 text-start text-sm leading-5 font-medium outline-none hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring motion-safe:transition-colors sm:text-base sm:leading-6">
                  <span
                    aria-hidden="true"
                    dir="ltr"
                    className="font-mono text-xs font-normal text-muted-foreground tabular-nums group-data-open/item:text-brand motion-safe:transition-colors"
                  >
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span>{question}</span>
                  <span
                    aria-hidden="true"
                    className="flex size-6 items-center justify-center rounded-full bg-background/70 text-muted-foreground group-data-open/item:bg-brand group-data-open/item:text-brand-foreground motion-safe:transition-colors motion-safe:duration-200"
                  >
                    <Plus className="size-3.5 group-data-open/item:rotate-45 motion-safe:transition-transform motion-safe:duration-200" />
                  </span>
                </Accordion.Trigger>
              </Accordion.Header>
              <Accordion.Panel className="h-[var(--accordion-panel-height)] overflow-hidden text-sm text-muted-foreground data-ending-style:h-0 data-ending-style:opacity-0 data-starting-style:h-0 data-starting-style:opacity-0 motion-safe:transition-[height,opacity] motion-safe:duration-300 motion-safe:ease-out">
                <div className="ps-9 pe-9 pb-4 leading-6">
                  {answer}
                </div>
              </Accordion.Panel>
            </Accordion.Item>
          ))}
        </Accordion.Root>
      </div>
    </section>
  )
}
