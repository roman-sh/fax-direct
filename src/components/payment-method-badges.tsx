import { CreditCard } from "lucide-react"
import Image from "next/image"

// Original acceptance marks; preserve the artwork's proportions and clear space.
const wallets = [
  { name: "bit", src: "/payment-methods/bit.svg", width: 21, height: 21 },
  { name: "Apple Pay", src: "/payment-methods/apple-pay.svg", width: 33, height: 21 },
  { name: "Google Pay", src: "/payment-methods/google-pay.svg", width: 52, height: 35 },
]

export function PaymentMethodBadges({
  includeCreditCard = false,
}: {
  includeCreditCard?: boolean
}) {
  // Google Pay's SVG includes transparent clear space above and below the mark.
  // Let that whitespace overflow instead of making the entire row taller.
  const slotClass = "flex h-6 w-14 shrink-0 items-center justify-center"

  return (
    <span role="group" aria-label="אמצעי תשלום" className="inline-flex max-w-full flex-wrap items-center gap-1 align-middle">
      {includeCreditCard ? (
        <span className={slotClass} role="img" aria-label="כרטיס אשראי" title="כרטיס אשראי">
          <CreditCard aria-hidden="true" className="size-6 text-foreground" />
        </span>
      ) : null}
      {wallets.map(({ name, src, width, height }) => (
        <span key={name} className={slotClass}>
          <Image
            src={src}
            alt={name}
            width={width}
            height={height}
          />
        </span>
      ))}
    </span>
  )
}
