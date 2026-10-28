import type { ReactNode } from "react"
import { CircleAlert } from "lucide-react"

import { Spinner } from "@/components/ui/spinner"

/** Matches the white hosted checkout surface before and after the PayMe page. */
export function PaymentStatusMessage({
  message,
  isError = false,
  children,
}: {
  message: string
  isError?: boolean
  children?: ReactNode
}) {
  return (
    <div dir="rtl" className="flex h-full w-full flex-col items-center bg-white px-6 pt-12 pb-8 font-sans text-zinc-900 sm:pt-16">
      <div role={isError ? "alert" : "status"} className="flex w-full max-w-lg flex-col items-center gap-6 text-center">
        {isError ? (
          <CircleAlert className="size-12 shrink-0 text-destructive" aria-hidden="true" />
        ) : (
          <Spinner className="size-12 shrink-0" strokeWidth={2.5} aria-hidden="true" />
        )}
        <p className="text-xl leading-relaxed font-semibold sm:text-2xl">{message}</p>
      </div>
      {children ? <div className="mt-6">{children}</div> : null}
    </div>
  )
}
