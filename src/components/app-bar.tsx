"use client"

import { DirectionProvider } from "@base-ui/react/direction-provider"
import { Menu } from "@base-ui/react/menu"
import { ArrowUpLeft, Menu as MenuIcon } from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import { useEffect, useState } from "react"

const navigationLabels = [
  "איך זה עובד",
  "מחיר ותשלום",
  "שאלות נפוצות",
  "יצירת קשר",
]

const placeholderTitle = "קישור לדוגמה — התוכן יתווסף בהמשך"

export function AppBar() {
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)")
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
        className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-5 py-4 sm:px-8 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:gap-6"
      >
        <Link
          href="/"
          aria-label="Fax Direct — דף הבית"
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

        <ul className="hidden items-center gap-0.5 rounded-full border border-border/60 bg-card/65 p-1 lg:flex">
          {navigationLabels.map((label) => (
            <li key={label}>
              {/* Information sections will be wired after the navbar review. */}
              <button
                type="button"
                aria-disabled="true"
                title={placeholderTitle}
                className="rounded-full px-4 py-2 text-sm font-medium whitespace-nowrap text-muted-foreground outline outline-transparent hover:bg-background hover:text-foreground hover:shadow-xs hover:outline-border focus-visible:bg-background focus-visible:text-foreground focus-visible:outline-ring motion-safe:transition-all"
              >
                {label}
              </button>
            </li>
          ))}
        </ul>

        <Link
          href="/#send-fax"
          className="group relative hidden h-11 w-fit items-center justify-self-end overflow-hidden rounded-full bg-primary py-1 ps-5 pe-12 text-sm font-medium text-primary-foreground hover:bg-primary/80 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring motion-safe:transition-all motion-safe:duration-500 motion-safe:hover:ps-12 motion-safe:hover:pe-5 motion-safe:focus-visible:ps-12 motion-safe:focus-visible:pe-5 lg:flex"
        >
          <span className="relative z-10">שליחת פקס</span>
          <span
            aria-hidden="true"
            className="absolute end-1 flex size-9 items-center justify-center rounded-full bg-background text-foreground motion-safe:transition-all motion-safe:duration-500 motion-safe:group-hover:end-[calc(100%-2.5rem)] motion-safe:group-hover:-rotate-45 motion-safe:group-focus-visible:end-[calc(100%-2.5rem)] motion-safe:group-focus-visible:-rotate-45"
          >
            <ArrowUpLeft className="size-4" />
          </span>
        </Link>

        <DirectionProvider direction="rtl">
          <Menu.Root open={menuOpen} onOpenChange={setMenuOpen}>
            <Menu.Trigger
              aria-label="פתיחת תפריט ניווט"
              className="flex size-11 items-center justify-center rounded-full border border-border bg-card/65 text-foreground transition-colors hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring lg:hidden"
            >
              <MenuIcon aria-hidden="true" className="size-5" />
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner
                side="bottom"
                align="end"
                sideOffset={10}
                className="z-50 lg:hidden"
              >
                <Menu.Popup
                  dir="rtl"
                  className="w-60 max-w-[calc(100vw-2rem)] origin-[var(--transform-origin)] rounded-2xl border border-border bg-popover p-2 text-popover-foreground shadow-lg outline-none motion-safe:transition-[opacity,transform] motion-safe:duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0"
                >
                  {navigationLabels.map((label) => (
                    <Menu.Item
                      key={label}
                      aria-disabled="true"
                      title={placeholderTitle}
                      className="rounded-xl px-3 py-2.5 text-start text-sm font-medium text-muted-foreground outline-none hover:bg-muted hover:text-foreground data-highlighted:bg-muted data-highlighted:text-foreground motion-safe:transition-colors"
                    >
                      {label}
                    </Menu.Item>
                  ))}
                  <Menu.LinkItem
                    render={<Link href="/#send-fax" />}
                    closeOnClick
                    className="mt-1 flex items-center justify-between rounded-xl bg-primary px-3 py-2.5 text-sm font-medium text-primary-foreground outline-none data-highlighted:bg-primary/80"
                  >
                    שליחת פקס
                    <ArrowUpLeft aria-hidden="true" className="size-4" />
                  </Menu.LinkItem>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </DirectionProvider>
      </nav>
    </header>
  )
}
