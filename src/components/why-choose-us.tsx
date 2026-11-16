import Image from "next/image"

import { PaymentMethodBadges } from "@/components/payment-method-badges"
import ComparisonCard, { type DifferenceItem } from "@/components/shadcn-space/card/card-21"

const differences: DifferenceItem[] = [
  {
    id: "registration",
    other: "חובת הרשמה ומסירת דוא״ל",
    our: "אין צורך בפרטים אישיים",
  },
  {
    id: "subscription",
    other: "מנוי עם חיוב מתחדש",
    our: "תשלום חד־פעמי, בלי מנוי",
  },
  {
    id: "payment-methods",
    other: "נדרשים פרטי כרטיס אשראי",
    our: (
      <span className="inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1">
        <span className="whitespace-nowrap">
          תשלום ב־<bdi dir="ltr">bit</bdi>
        </span>
        <PaymentMethodBadges compact onDark />
      </span>
    ),
  },
  {
    id: "after-delivery",
    other: "תשלום מראש",
    our: "תשלום רק לאחר המסירה",
  },
  {
    id: "resolution",
    other: <>רזולוציה נמוכה · <bdi dir="ltr" className="whitespace-nowrap">100 DPI</bdi></>,
    our: (
      <>
        רזולוציה גבוהה ·{" "}
        <bdi dir="ltr" className="whitespace-nowrap">200 DPI</bdi>
      </>
    ),
  },
  {
    id: "live-log",
    other: "עדכון בדוא״ל בסיום השליחה",
    our: "יומן שידור בזמן אמת",
  },
  {
    id: "confirmation-copy",
    other: "אישור בדוא״ל בלבד",
    our: "אישור בדוא״ל עם עותק הפקס",
  },
]

export function WhyChooseUs({ inPopover = false }: { inPopover?: boolean }) {
  const comparison = (
    <ComparisonCard
      data={differences}
      ourLabel="פקס דיירקט"
      otherLabel="שירותי פקס אחרים"
      logo={<Image src="/symbol.svg" alt="" width={32} height={32} className="size-8 shrink-0" />}
    />
  )

  if (inPopover) return comparison

  return (
    <section
      id="why-us"
      aria-labelledby="why-us-title"
      className="scroll-mt-8 bg-[#e4e2de] px-4 pt-10 pb-8 sm:px-6 sm:pt-12 sm:pb-10"
    >
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 sm:gap-8">
        <div className="text-center">
          <h2
            id="why-us-title"
            className="text-2xl leading-tight font-semibold text-balance sm:text-3xl"
          >
            למה פקס דיירקט?
          </h2>
        </div>
        {comparison}
      </div>
    </section>
  )
}
