"use client"

import { Drawer } from "@base-ui/react/drawer"
import { ChevronLeft, Menu, X } from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import { useCallback, useEffect, useState, type ComponentProps, type ReactNode } from "react"

import { Faq, PAYMENT_FAQ_ID } from "@/components/faq"
import { cn } from "@/lib/utils"

const navigationItems = [
  { label: "מחיר ותשלום", id: "pricing" },
  { label: "שאלות נפוצות", id: "faq" },
  { label: "למה פקס דיירקט", id: "why-us" },
] as const

type SectionId = (typeof navigationItems)[number]["id"]
type DrawerTarget = SectionId | typeof PAYMENT_FAQ_ID
type DrawerInformation = Record<Exclude<SectionId, "faq">, ReactNode> & {
  faq: Pick<ComponentProps<typeof Faq>, "price" | "maxPages" | "maxFileBytes">
}

const menuItemClass = "flex min-h-11 w-full items-center justify-between gap-3 rounded-md px-3 py-2.5 text-start text-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
const headerButtonClass = "grid size-10 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"

export function AppBar({ information }: { information?: DrawerInformation }) {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [linkedSection, setLinkedSection] = useState<DrawerTarget | null>(null)
  const hasInformation = information !== undefined
  const showPaymentAnswer = linkedSection === PAYMENT_FAQ_ID

  useEffect(() => {
    if (!hasInformation) return

    function restoreSectionFromHash() {
      const section = sectionForHash(window.location.hash)
      setLinkedSection(section)
      setDrawerOpen(section !== null)
    }

    restoreSectionFromHash()
    window.addEventListener("hashchange", restoreSectionFromHash)
    return () => window.removeEventListener("hashchange", restoreSectionFromHash)
  }, [hasInformation])

  // The drawer portal mounts after opening. Scroll once its content is available.
  const scrollDrawer = useCallback((content: HTMLDivElement | null) => {
    if (!content || !drawerOpen) return
    const target = linkedSection ? content.querySelector<HTMLElement>("#" + linkedSection) : null
    content.scrollTop = target
      ? content.scrollTop + target.getBoundingClientRect().top - content.getBoundingClientRect().top
      : 0
  }, [drawerOpen, linkedSection])

  return (
    <Drawer.Root
      swipeDirection="left"
      open={drawerOpen}
      onOpenChange={(open) => {
        setDrawerOpen(open)
        if (!open) {
          setLinkedSection(null)
          clearSectionHash()
        }
      }}
    >
      <header className={cn("shrink-0", !hasInformation && "border-b border-border/70 bg-background")}>
        <nav
          aria-label="ניווט ראשי"
          className={cn(
            "mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-5 py-4 sm:px-8",
            hasInformation && "py-3 lg:px-5 xl:px-8"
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
          <Drawer.Trigger
            aria-label={hasInformation ? "מידע על פקס דיירקט" : "פתיחת תפריט ניווט"}
            className="grid size-11 place-items-center rounded-full border border-border bg-card/65 text-foreground hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
          >
            <Menu aria-hidden="true" className="size-5" />
          </Drawer.Trigger>
        </nav>
      </header>

      <Drawer.Portal>
        <Drawer.Backdrop className="fixed inset-0 z-40 bg-black/20" />
        <Drawer.Viewport className="fixed inset-0 z-50">
          <Drawer.Popup
            dir="rtl"
            className="absolute inset-y-0 left-0 flex w-full translate-x-(--drawer-swipe-movement-x) flex-col overflow-hidden bg-card text-card-foreground outline-none md:w-[min(92vw,48rem)] md:shadow-xl motion-safe:transition-transform motion-safe:duration-200 data-ending-style:-translate-x-full data-starting-style:-translate-x-full data-swiping:transition-none"
          >
            <header className="flex shrink-0 items-center justify-end gap-2 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2 sm:px-6">
              <Drawer.Title className={hasInformation ? "sr-only" : "flex-1 font-semibold"}>
                {hasInformation ? "מידע על פקס דיירקט" : "תפריט ניווט"}
              </Drawer.Title>
              <Drawer.Close aria-label="סגירה" className={headerButtonClass}>
                <X aria-hidden="true" className="size-5" />
              </Drawer.Close>
            </header>

            <Drawer.Content
              ref={scrollDrawer}
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6"
            >
              {information ? (
                <div className="space-y-8">
                  {navigationItems.map(({ label, id }) => (
                    <section key={id} id={id}>
                      {id !== "pricing" && <h2 className="mb-3 text-base font-semibold">{label}</h2>}
                      {id === "faq" ? (
                        <Faq
                          key={showPaymentAnswer ? PAYMENT_FAQ_ID : id}
                          {...information.faq}
                          inPopover
                          openPaymentQuestion={showPaymentAnswer}
                        />
                      ) : information[id]}
                    </section>
                  ))}
                </div>
              ) : (
                <nav aria-label="מידע על פקס דיירקט" className="flex flex-col gap-1">
                  {navigationItems.map(({ label, id }) => (
                    <Link key={id} href={"/#" + id} className={menuItemClass} onClick={() => setDrawerOpen(false)}>
                      {label}
                      <ChevronLeft aria-hidden="true" className="size-4 text-muted-foreground" />
                    </Link>
                  ))}
                </nav>
              )}
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  )
}

function sectionForHash(hash: string): DrawerTarget | null {
  if (hash === "#" + PAYMENT_FAQ_ID) return PAYMENT_FAQ_ID
  return navigationItems.find(({ id }) => hash === "#" + id)?.id ?? null
}

function clearSectionHash() {
  const { pathname, search, hash } = window.location
  if (sectionForHash(hash)) {
    window.history.replaceState(window.history.state, "", pathname + search)
  }
}
