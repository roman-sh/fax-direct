import Image from "next/image"

import { cn } from "@/lib/utils"

// Transparent wordmarks share the same compact row in confirmation and FAQ.
const wallets = [
  { name: "bit", src: "/payment-methods/bit.svg", lightSrc: "/payment-methods/bit-light.svg", width: 34, height: 19 },
  { name: "Apple Pay", src: "/payment-methods/apple-pay.svg", width: 50, height: 22 },
  { name: "Google Pay", src: "/payment-methods/google-pay.svg", lightSrc: "/payment-methods/google-pay-light.svg", width: 54, height: 22 },
]

export function PaymentMethodBadges({
  includeCreditCard = false,
  compact = false,
  onDark = false,
}: {
  includeCreditCard?: boolean
  compact?: boolean
  onDark?: boolean
}) {
  const slotClass = compact
    ? "inline-flex h-4 shrink-0 items-center justify-center"
    : "flex h-6 shrink-0 items-center justify-center"
  const logoScale = compact ? 0.72 : 0.9

  return (
    <span role="group" aria-label="אמצעי תשלום" className={cn("inline-flex max-w-full items-center align-middle", compact ? "flex-nowrap gap-1.5 leading-none" : "flex-wrap gap-x-4 gap-y-2")}>
      {wallets.map(({ name, src, lightSrc, width, height }) => (
        <span key={name} className={slotClass}>
          <Image
            src={onDark && lightSrc ? lightSrc : src}
            alt={name}
            width={Math.round(width * logoScale)}
            height={Math.round(height * logoScale)}
            className={cn(
              name === "bit" && "-translate-y-px",
              onDark && name === "Apple Pay" && "brightness-0 invert"
            )}
          />
        </span>
      ))}
      {includeCreditCard ? (
        <span className={cn(slotClass, "ps-1")} role="img" aria-label="כרטיס אשראי" title="כרטיס אשראי">
          <svg aria-hidden="true" className="-translate-y-0.5" width={Math.round(32 * logoScale)} height={Math.round(22 * logoScale)} viewBox="0 0 32 22" fill="none">
            <rect x="1" y="1" width="30" height="20" rx="3" fill="#355569" />
            <path d="M4 1h24a3 3 0 0 1 3 3v3H1V4a3 3 0 0 1 3-3Z" fill="#53798F" />
            <rect x="5" y="9" width="7" height="5" rx="1" fill="#E4C580" />
            <path d="M7.5 9v5M5 11.5h7" stroke="#B79551" strokeWidth=".7" />
            <path d="M5 17h5m3 0h5" stroke="#E6EDF1" strokeWidth="1.2" strokeLinecap="round" />
            <circle cx="24" cy="16" r="2.5" fill="#DEE8EE" />
            <circle cx="27" cy="16" r="2.5" fill="#A8BEC9" fillOpacity=".9" />
          </svg>
        </span>
      ) : null}
    </span>
  )
}
