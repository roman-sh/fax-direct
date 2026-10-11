import type { ReactNode } from "react"
import { Eye, FileText, Phone } from "lucide-react"

type DocumentDetailsProps = {
  fileSummary: string
  recipientSummary: string
  pageDetails?: ReactNode
}

/**
 * Displays the same compact document and recipient rows throughout checkout
 * and delivery, without owning payment or transmission state.
 *
 * @param props - Filename, fax number and optional page-row content. The caller
 * supplies either the page count and preview link or live transmission progress;
 * omitting `pageDetails` hides that row, including its icon.
 * @returns Aligned icon rows with direction-safe text and a masked filename.
 */
export function DocumentDetails({
  fileSummary,
  recipientSummary,
  pageDetails,
}: DocumentDetailsProps) {
  return (
    <ul className="flex min-w-0 flex-col gap-3 text-sm">
      <li className="grid grid-cols-[1.25rem_minmax(0,1fr)] items-start gap-3">
        <FileText
          className="mt-0.5 size-5 text-muted-foreground"
          aria-hidden="true"
        />
        <span className="min-w-0 font-semibold leading-6 [overflow-wrap:anywhere]">
          <span className="sr-only">מסמך: </span>
          <bdi dir="auto" data-clarity-mask="true">{fileSummary}</bdi>
        </span>
      </li>
      <li className="grid grid-cols-[1.25rem_minmax(0,1fr)] items-center gap-3">
        <Phone className="size-5 text-muted-foreground" aria-hidden="true" />
        <span className="min-w-0 leading-6">
          <span className="sr-only">מספר פקס: </span>
          <bdi dir="ltr" className="font-medium tabular-nums">
            {recipientSummary}
          </bdi>
        </span>
      </li>
      {pageDetails != null && (
        <li className="grid grid-cols-[1.25rem_minmax(0,1fr)] items-start gap-3">
          <Eye
            className="mt-0.5 size-5 text-muted-foreground"
            aria-hidden="true"
          />
          <div className="min-w-0 leading-6">
            <span className="sr-only">עמודים: </span>
            {pageDetails}
          </div>
        </li>
      )}
    </ul>
  )
}
