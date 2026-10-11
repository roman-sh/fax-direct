import { QrCode } from "lucide-react"

/**
 * Local iframe content for the card preview, never a real payment checkout.
 * The non-scannable icon shows the proposed panel size without contacting
 * PayMe. It does not reproduce or verify PayMe's responsive checkout layout.
 */
export default function BitCheckoutPreview() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-2 bg-white p-3 text-center text-black">
      <p className="text-sm font-medium">סרקו לתשלום בביט</p>
      <QrCode
        className="size-36"
        strokeWidth={1}
        aria-hidden="true"
      />
      <p className="text-xs text-neutral-500">
        תצוגה מקדימה בלבד — לא לתשלום
      </p>
    </main>
  )
}
