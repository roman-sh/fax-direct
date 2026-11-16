"use client"

import { DirectionProvider } from "@base-ui/react/direction-provider"
import { Menu } from "@base-ui/react/menu"
import { Popover } from "@base-ui/react/popover"
import { Menu as MenuIcon, X } from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import { useEffect, useRef, useState, type ReactNode } from "react"

import { cn } from "@/lib/utils"

const navigationItems = [
  { label: "למה פקס דיירקט", id: "why-us" },
  { label: "מחיר ותשלום", id: "pricing" },
  { label: "שאלות נפוצות", id: "faq" },
] as const

type SectionId = (typeof navigationItems)[number]["id"]

const desktopItemClass = "block rounded-full px-4 py-2 text-sm font-medium whitespace-nowrap text-muted-foreground outline outline-transparent hover:bg-background hover:text-foreground hover:shadow-xs hover:outline-border focus-visible:bg-background focus-visible:text-foreground focus-visible:outline-ring motion-safe:transition-all"
const mobileItemClass = "block min-h-11 w-full rounded-xl px-3 py-2.5 text-start text-sm font-medium whitespace-nowrap text-muted-foreground outline-none hover:bg-muted hover:text-foreground data-highlighted:bg-muted data-highlighted:text-foreground motion-safe:transition-colors"

export function AppBar({ information }: { information?: Record<SectionId, ReactNode> }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [activeSection, setActiveSection] = useState<SectionId | null>(null)
  const headerAnchor = useRef<HTMLElement>(null)
  const menuTrigger = useRef<HTMLButtonElement>(null)
  const hasInformation = information !== undefined

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 768px)")
    const closeMobileMenu = () => {
      if (desktop.matches) setMenuOpen(false)
    }

    desktop.addEventListener("change", closeMobileMenu)
    return () => desktop.removeEventListener("change", closeMobileMenu)
  }, [])

  useEffect(() => {
    if (!hasInformation) return

    function restoreSectionFromHash() {
      setActiveSection(sectionForHash(window.location.hash))
    }

    restoreSectionFromHash()
    window.addEventListener("hashchange", restoreSectionFromHash)
    return () => window.removeEventListener("hashchange", restoreSectionFromHash)
  }, [hasInformation])

  function showSection(id: SectionId | null) {
    setActiveSection(id)
    const { pathname, search, hash } = window.location
    if (id || sectionForHash(hash)) {
      window.history.replaceState(window.history.state, "", id ? `#${id}` : `${pathname}${search}`)
    }
  }

  const activeItem = navigationItems.find(({ id }) => id === activeSection)

  return (
    <Popover.Root
      open={hasInformation && activeSection !== null}
      triggerId={activeSection ? `nav-${activeSection}` : null}
      onOpenChange={(open, details) => {
        if (!open) {
          showSection(null)
          return
        }
        const item = navigationItems.find(({ id }) => details.trigger?.id === `nav-${id}`)
        if (item) showSection(item.id)
      }}
    >
      <header
        ref={headerAnchor}
        className={cn("shrink-0", !hasInformation && "border-b border-border/70 bg-background")}
      >
        <nav
          aria-label="ניווט ראשי"
          className={cn(
            "mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-5 py-4 sm:px-8 md:grid md:grid-cols-[1fr_auto_1fr] md:gap-6",
            hasInformation && "py-3 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:gap-3 lg:px-5 xl:gap-6 xl:px-8"
          )}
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
              className={cn("h-9 w-auto sm:h-10", hasInformation && "h-10 sm:h-11 lg:h-8 xl:h-11")}
            />
          </Link>

          <ul className="hidden items-center gap-0.5 rounded-full border border-border/60 bg-card/65 p-1 md:flex">
            {navigationItems.map(({ label, id }) => (
              <li key={id}>
                {hasInformation ? (
                  <Popover.Trigger
                    id={`nav-${id}`}
                    className={cn(desktopItemClass, "aria-expanded:bg-background aria-expanded:text-foreground lg:px-2 xl:px-4")}
                  >
                    {label}
                  </Popover.Trigger>
                ) : (
                  <Link href={`/#${id}`} className={desktopItemClass}>{label}</Link>
                )}
              </li>
            ))}
          </ul>

          <DirectionProvider direction="rtl">
            <Menu.Root open={menuOpen} onOpenChange={setMenuOpen}>
              <Menu.Trigger
                ref={menuTrigger}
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
                    {navigationItems.map(({ label, id }) => hasInformation ? (
                      <Menu.Item key={id} onClick={() => showSection(id)} closeOnClick className={mobileItemClass}>
                        {label}
                      </Menu.Item>
                    ) : (
                      <Menu.LinkItem
                        key={id}
                        render={<Link href={`/#${id}`} />}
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

      {activeItem && information && (
        <Popover.Portal>
          <Popover.Positioner
            dir="ltr"
            anchor={headerAnchor}
            side="bottom"
            align="start"
            sideOffset={12}
            // Start at the gray column's left edge on desktop, then cross into the yellow.
            alignOffset={({ anchor, positioner }) => window.matchMedia("(min-width: 1024px)").matches
              ? -16
              : (anchor.width - positioner.width) / 2}
            className="z-50"
          >
            <Popover.Popup
              dir="rtl"
              finalFocus={() => menuTrigger.current?.getClientRects().length ? menuTrigger.current : true}
              className={cn(
                "flex max-h-[min(76dvh,var(--available-height))] flex-col overflow-hidden rounded-[6px] border border-border bg-popover bg-linear-to-b from-card to-background text-popover-foreground shadow-xl ring-1 ring-foreground/5 outline-none",
                activeItem.id === "why-us"
                  ? "w-[calc(100vw-2rem)] max-w-3xl"
                  : "w-[calc(var(--anchor-width,100vw)-2rem)] max-w-lg"
              )}
            >
              <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border/70 px-4 py-2">
                <Popover.Title className="text-base font-semibold">{activeItem.label}</Popover.Title>
                <Popover.Close
                  type="button"
                  aria-label="סגירה"
                  className="grid size-10 place-items-center rounded-[6px] text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <X aria-hidden="true" className="size-5" />
                </Popover.Close>
              </div>
              <div key={activeItem.id} className="min-h-0 overflow-y-auto overscroll-contain p-4">
                {information[activeItem.id]}
              </div>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      )}
    </Popover.Root>
  )
}

function sectionForHash(hash: string): SectionId | null {
  return navigationItems.find(({ id }) => hash === `#${id}`)?.id ?? null
}
