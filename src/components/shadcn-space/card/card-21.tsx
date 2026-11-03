import type { CSSProperties, ReactNode } from "react"
import { Check, X } from "lucide-react"

import { Card, CardContent } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { cn } from "@/lib/utils"

export type DifferenceItem = {
  id: string
  other: ReactNode
  our: ReactNode
}

type ComparisonCardProps = {
  data: readonly DifferenceItem[]
  ourLabel: string
  otherLabel: string
  logo?: ReactNode
}

/** Adapted from Shadcn Space's highlighted comparison card for RTL content. */
export default function ComparisonCard({
  data,
  ourLabel,
  otherLabel,
  logo,
}: ComparisonCardProps) {
  return (
    <div
      dir="rtl"
      data-comparison-card
      className="relative isolate mx-auto w-full min-w-0 max-w-239 overflow-hidden rounded-[1.5rem] border border-border bg-card p-0.5"
      // Preserve the reference palette within this card, independently of the
      // site's warm light/dark themes. These variables do not affect the page.
      style={{
        "--comparison-rows": data.length + 1,
        "--background": "#ffffff",
        "--card": "#ffffff",
        "--foreground": "#090b13",
        "--card-foreground": "#090b13",
        "--muted-foreground": "#596273",
        "--border": "#e6e8ed",
        "--primary": "#050914",
      } as CSSProperties}
    >
      <span aria-hidden="true" className="comparison-card-beam" />
      <Card className="relative z-10 w-full gap-0 rounded-[calc(1.5rem-2px)] bg-card p-3 ring-0">
        <CardContent className="grid min-w-0 grid-cols-1 gap-x-2 gap-y-5 p-0 md:grid-cols-2 md:gap-x-6">
          {/* Both columns share row tracks on desktop, including wrapped
              wallet text. On mobile our benefits are shown first. */}
          <ComparisonColumn label={ourLabel} logo={logo} data={data} highlighted />
          <ComparisonColumn label={otherLabel} data={data} />
        </CardContent>
      </Card>
    </div>
  )
}

function ComparisonColumn({
  label,
  logo,
  data,
  highlighted = false,
}: {
  label: string
  logo?: ReactNode
  data: readonly DifferenceItem[]
  highlighted?: boolean
}) {
  const Icon = highlighted ? Check : X

  return (
    <div
      data-comparison-column={highlighted ? "ours" : "others"}
      className={cn(
        "relative isolate flex min-w-0 flex-col gap-6 overflow-hidden rounded-2xl p-6 md:row-start-1 md:row-span-(--comparison-rows) md:grid md:grid-rows-subgrid md:gap-y-5",
        highlighted
          ? "border border-border bg-background text-foreground md:col-start-1"
          : "text-foreground md:col-start-2"
      )}
      style={highlighted ? {
        "--background": "#050914",
        "--foreground": "#e5e7eb",
        "--border": "#1d2430",
      } as CSSProperties : undefined}
    >
      {highlighted ? (
        <span aria-hidden="true" className="pointer-events-none absolute -right-64 -bottom-48 -z-10 size-116 rounded-full bg-white/50 opacity-50 blur-3xl" />
      ) : null}
      <div className="flex min-w-0 flex-col gap-6">
        <h3 className="flex min-h-8 items-center gap-3 text-xl leading-8 font-medium sm:text-2xl">
          {logo}
          {label}
        </h3>
        <Separator className="bg-border" />
      </div>
      <ul role="list" className="flex min-w-0 flex-col gap-5 md:contents">
        {data.map((item) => (
          <li key={item.id} data-comparison-feature={item.id} className="flex min-w-0 items-start gap-3 text-base leading-6">
            <Icon aria-hidden="true" className={cn("mt-0.5 size-5 shrink-0", highlighted ? "text-foreground" : "text-muted-foreground")} />
            <span className={cn("min-w-0", highlighted ? "text-foreground" : "text-muted-foreground")}>
              {highlighted ? item.our : item.other}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
