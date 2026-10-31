"use client"

import { DirectionProvider } from "@base-ui/react/direction-provider"
import { Menu } from "@base-ui/react/menu"
import { Menu as MenuIcon } from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import { useEffect, useState } from "react"

const navigationItems = [
  { label: "למה פקס דיירקט", href: "/#why-us" },
  { label: "מחיר ותשלום", href: "/#pricing" },
  { label: "שאלות נפוצות", href: "/#faq" },
]

const desktopItemClass = "block rounded-full px-4 py-2 text-sm font-medium whitespace-nowrap text-muted-foreground outline outline-transparent hover:bg-background hover:text-foreground hover:shadow-xs hover:outline-border focus-visible:bg-background focus-visible:text-foreground focus-visible:outline-ring motion-safe:transition-all"
const mobileItemClass = "block min-h-11 w-full rounded-xl px-3 py-2.5 text-start text-sm font-medium whitespace-nowrap text-muted-foreground outline-none hover:bg-muted hover:text-foreground data-highlighted:bg-muted data-highlighted:text-foreground motion-safe:transition-colors"

export function AppBar() {
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 768px)")
    const closeMobileMenu = () => {
      if (desktop.matches) setMenuOpen(false)
    }

    desktop.addEventListener("change", closeMobileMenu)
    return () => desktop.removeEventListener("change", closeMobileMenu)
  }, [])

  return (
    <header className="shrink-0 border-b border-border/70 bg-background">
      <nav
        aria-label="ניווט ראשי"
        className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-5 py-4 sm:px-8 md:grid md:grid-cols-[1fr_auto_1fr] md:gap-6"
      >
        <Link
          href="/"
          aria-label="פקס דיירקט — דף הבית"
          className="w-fit rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
        >
          <Image
            src="/fax-direct-logo.png"
            alt="fax.direct"
            width={491}
            height={156}
            className="h-9 w-auto sm:h-10"
          />
        </Link>

        <ul className="hidden items-center gap-0.5 rounded-full border border-border/60 bg-card/65 p-1 md:flex">
          {navigationItems.map(({ label, href }) => (
            <li key={label}>
              <Link href={href} className={desktopItemClass}>
                {label}
              </Link>
            </li>
          ))}
        </ul>

        <DirectionProvider direction="rtl">
          <Menu.Root open={menuOpen} onOpenChange={setMenuOpen}>
            <Menu.Trigger
              aria-label="פתיחת תפריט ניווט"
              className="flex size-11 items-center justify-center rounded-full border border-border bg-card/65 text-foreground transition-colors hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring md:hidden"
            >
              <MenuIcon aria-hidden="true" className="size-5" />
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner
                side="bottom"
                align="end"
                sideOffset={10}
                className="z-50 md:hidden"
              >
                <Menu.Popup
                  dir="rtl"
                  className="flex w-60 max-w-[calc(100vw-2rem)] origin-[var(--transform-origin)] flex-col gap-0.5 rounded-2xl border border-border bg-popover p-2 text-popover-foreground shadow-lg outline-none motion-safe:transition-[opacity,transform] motion-safe:duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0"
                >
                  {navigationItems.map(({ label, href }) => (
                    <Menu.LinkItem
                      key={label}
                      render={<Link href={href} />}
                      closeOnClick
                      className={mobileItemClass}
                    >
                      {label}
                    </Menu.LinkItem>
                  ))}
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </DirectionProvider>
      </nav>
    </header>
  )
}
