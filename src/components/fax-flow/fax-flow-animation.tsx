"use client"

import { useEffect, useId, useRef, useState } from "react"
import Image from "next/image"
import { AnimatePresence, LayoutGroup, MotionConfig, motion } from "motion/react"
import { Check, CheckCircle2, FileText, LoaderCircle, LockKeyhole, Mail, MousePointer2, Phone, Send } from "lucide-react"

import { ENTRY_LAYOUT_TRANSITION } from "@/components/fax-flow/entry-motion"
import { FAX_DEMO_DURATION, getFaxDemoFrame } from "@/components/fax-flow/fax-flow-animation-timeline"
import { PaymentMethodBadges } from "@/components/payment-method-badges"
import { formatFaxQuote } from "@/lib/format-fax-quote"
import { cn } from "@/lib/utils"
import type { FaxSessionQuote } from "@/shared/session/fax-session.types"

type DemoFrame = ReturnType<typeof getFaxDemoFrame>

/** A miniature illustration with playback only; no real fax or payment actions. */
export function FaxFlowAnimation({ quote }: { quote: FaxSessionQuote }) {
  const [elapsed, setElapsed] = useState(0)
  const [visible, setVisible] = useState(false)
  const [tabVisible, setTabVisible] = useState(true)
  const [isPaused, setIsPaused] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const id = useId()
  const frame = getFaxDemoFrame(elapsed)

  useEffect(() => {
    const update = () => setTabVisible(document.visibilityState !== "hidden")
    update()
    document.addEventListener("visibilitychange", update)
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    if (root.current) observer.observe(root.current)
    return () => {
      document.removeEventListener("visibilitychange", update)
      observer.disconnect()
    }
  }, [])

  useEffect(() => {
    if (!visible || !tabVisible || isPaused) return
    let last = performance.now()
    const timer = window.setInterval(() => {
      const now = performance.now()
      const delta = now - last
      last = now
      setElapsed((value) => value + delta)
    }, 100)
    return () => window.clearInterval(timer)
  }, [visible, tabVisible, isPaused])

  return (
    <div ref={root} dir="rtl" role="button" tabIndex={0}
      aria-label={isPaused ? "המשך הדגמת שליחת פקס" : "השהיית הדגמת שליחת פקס"}
      aria-pressed={isPaused}
      onClick={() => setIsPaused((value) => !value)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault()
          setIsPaused((value) => !value)
        }
      }}
      className="@container/fax-demo min-w-0 cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
      <LayoutGroup id={id}>
        <MotionConfig transition={ENTRY_LAYOUT_TRANSITION}>
          <div role="img" aria-label="הדגמה: העלאת מסמך, הזנת מספר פקס, אישור ושליחה, מעקב ביומן השידור ותשלום רק לאחר מסירה מוצלחת.">
            {/* The transform is visual only: the same fixed layout height is
                retained, with room for the angled corners inside the card. */}
            <motion.div aria-hidden="true" data-demo-illustration
              className="pointer-events-none select-none"
              style={{ rotateZ: -4, rotateY: 8, scale: 0.86, transformPerspective: 1200 }}>
              {/* A fresh scene tree also resets Motion's progress values;
                  the new loop must never interpolate back from 100%. */}
              <FaxAnimationScene key={Math.floor(elapsed / FAX_DEMO_DURATION)} frame={frame} quote={quote} />
            </motion.div>
          </div>
        </MotionConfig>
      </LayoutGroup>
    </div>
  )
}

/** Exported separately so every frame can be checked without a browser/timer. */
export function FaxAnimationScene({ frame, quote }: { frame: DemoFrame; quote: FaxSessionQuote }) {
  const { index, scene } = frame
  const hasRecipient = index >= 3
  const confirming = index >= 3 && index <= 5
  const sending = index >= 6
  const delivered = index >= 9
  const checkout = index >= 10
  const documentReleased = scene !== "document" || frame.progress >= 0.75
  const dragProgress = Math.min(1, frame.progress / 0.65)
  const dragPosition = 1 - (1 - dragProgress) ** 3
  const price = formatFaxQuote(quote)
  const title = checkout ? "תשלום מאובטח" : delivered ? "הפקס נמסר בהצלחה" : sending ? "סטטוס השליחה" : confirming ? "אישור ושליחה" : scene === "recipient" ? "המסמך ומספר הפקס" : "מסמך לשליחה"

  return (
    <div data-fax-demo-scene={scene} dir="rtl" className="overflow-hidden rounded-xl border border-border bg-card shadow-lg shadow-foreground/5">
      <div data-demo-header className="flex h-12 items-center justify-between gap-2 border-b border-border px-3 py-2">
        <span className="flex min-w-0 flex-1 items-center gap-1.5 text-[11px] font-semibold">
          {delivered && !checkout ? <CheckCircle2 className="size-4 shrink-0 text-success" /> : checkout ? <LockKeyhole className="size-3.5 shrink-0 text-brand" /> : <Send className="size-3.5 shrink-0 text-brand" />}
          <span className="truncate">{title}</span>
        </span>
        <Image src="/fax-direct-logo.png" alt="fax.direct" width={491} height={156} className="h-4 w-auto max-w-[24%] shrink-0 object-contain" />
      </div>
      {/* Match the opening scene at each breakpoint; no beat may grow the
          stage. Internal panels use compact natural rows rather than stretch. */}
      <div data-demo-stage className="relative h-[21rem] overflow-hidden p-3 @min-[360px]/fax-demo:h-[16rem]">
        <AnimatePresence mode="popLayout" initial={false}>
          {!checkout ? <motion.div key="fax" layout initial={{ opacity: 1 }} exit={{ opacity: 0, scale: 0.96 }} className="grid h-full min-h-0 min-w-0 content-start gap-2 @min-[360px]/fax-demo:grid-cols-[0.9fr_1.1fr]">
            <motion.div key="summaries" layout data-demo-summary-stack
              className="flex min-w-0 flex-col gap-2 self-start @min-[360px]/fax-demo:col-start-1 @min-[360px]/fax-demo:row-start-1">
            <motion.div key="document" layout layoutId="demo-document" className="relative min-h-[66px] min-w-0">
              <AnimatePresence initial={false}>
                {!documentReleased ? <motion.div key="dragged-page" data-demo-dragged-document
                  initial={false}
                  animate={{ x: `${-68 * (1 - dragPosition)}cqw`, y: -Math.sin(dragProgress * Math.PI) * 18, rotate: -14 * (1 - dragPosition), opacity: Math.min(1, frame.progress * 12) }}
                  exit={{ opacity: 0, scale: 0.8, transition: { duration: 0.18 } }}
                  transition={{ duration: 0.12, ease: "linear" }}
                  className="absolute right-3 top-2 z-10 h-14 w-10 rounded-[3px] bg-card text-brand shadow-md">
                  <FileText className="size-full" strokeWidth={1.2} />
                  <MousePointer2 className="absolute -bottom-2 -right-2 size-5 fill-foreground text-card drop-shadow-sm" />
                </motion.div> : null}
              </AnimatePresence>
              {documentReleased ? <motion.div data-demo-document-summary initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}
                className="min-w-0 rounded-lg border border-border bg-muted/25 p-2.5">
              <div className="flex items-center gap-2">
                <div className="rounded-lg border border-border bg-card p-2 text-brand"><FileText className="size-4" /></div>
                <div className="min-w-0 flex-1"><p className="truncate text-[11px] font-medium">מסמך.pdf</p><p className="mt-1 text-[9px] text-muted-foreground">2 עמודים · 240 KB</p></div>
                {index >= 2 ? <Check className="size-3.5 shrink-0 text-brand" /> : null}
              </div>
              {scene === "uploading" ? <div className="mt-3 space-y-2"><p className="text-[9px] text-brand">מכינים את המסמך…</p><div className="h-1 overflow-hidden bg-muted"><div style={{ width: `${5 + frame.progress * 95}%` }} className="h-full bg-brand" /></div></div> : null}
              </motion.div> : null}
            </motion.div>
            {hasRecipient ? <motion.div key="phone-summary" layout layoutId="demo-phone" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex min-w-0 items-center gap-2 rounded-lg border border-border bg-muted/25 p-2.5">
              <span className="rounded-lg border border-border bg-card p-2 text-brand"><Phone className="size-4" /></span>
              <div className="min-w-0"><p className="text-[9px] text-muted-foreground">מספר הפקס של הנמען</p><bdi dir="ltr" className="font-mono text-[11px] font-medium">03-1234567</bdi></div>
            </motion.div> : null}
            </motion.div>
            {scene === "recipient" ? <motion.div key="phone-input" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="flex min-w-0 flex-col justify-center gap-3 py-4 @min-[360px]/fax-demo:col-start-2 @min-[360px]/fax-demo:row-start-1">
              <span className="text-[11px] font-semibold">מספר הפקס של הנמען</span>
              <motion.div layoutId="demo-phone" className="flex h-11 items-center gap-2 rounded-xl border border-brand bg-card px-2.5 ring-2 ring-brand/20">
                <Phone className="size-4 shrink-0 text-brand" /><span dir="ltr" className="min-w-0 flex-1 text-center font-mono text-xs">{"03-1234567".slice(0, Math.min(10, Math.floor(frame.progress * 15)))}<span className="text-brand">│</span></span>
              </motion.div>
              <span className="text-[9px] text-muted-foreground">מספר בישראל, כולל קידומת.</span>
            </motion.div> : null}
            {confirming ? <motion.div key="confirm" layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} className="flex min-w-0 flex-col gap-2 self-start rounded-lg border border-border p-2.5 @min-[360px]/fax-demo:col-start-2 @min-[360px]/fax-demo:row-start-1">
              <p className="text-[11px] font-semibold">תשלום לאחר המסירה</p>
              <p className="text-[10px] leading-4 text-muted-foreground">משלמים רק לאחר מסירה מוצלחת. אם הפקס לא יימסר, לא יידרש תשלום.</p>
              <div className="flex items-start gap-2 text-[10px] leading-4">
                <span data-demo-acknowledged={index >= 4} className={cn("mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-[3px] border border-foreground bg-card", index >= 4 && "ring-2 ring-brand/15")}>
                  {index >= 4 ? <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }}><Check className="size-3" strokeWidth={3} /></motion.span> : null}
                </span>
                <span>ברור לי שלאחר המסירה עליי לשלם <bdi dir="ltr" className="whitespace-nowrap font-medium">{price}</bdi>.</span>
              </div>
              <motion.span data-demo-action="send" animate={{ scale: scene === "send" ? 0.95 : 1, opacity: index >= 4 ? 1 : 0.4 }} className="flex w-fit items-center gap-2 rounded-md bg-primary px-3 py-2 text-[11px] font-medium text-primary-foreground"><Send className="size-3.5" />שליחת הפקס</motion.span>
            </motion.div> : null}
            {sending ? <motion.div key="transmission" layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="flex min-w-0 flex-col gap-2 self-start rounded-lg bg-muted/30 p-2.5 @min-[360px]/fax-demo:col-start-2 @min-[360px]/fax-demo:row-start-1">
              <div className={cn("flex items-center gap-1.5 text-[11px] font-semibold", delivered ? "text-success" : "text-brand")}>
                {delivered ? <CheckCircle2 className="size-4 shrink-0" /> : <span style={{ transform: `rotate(${frame.progress * 360}deg)` }}><LoaderCircle className="size-3.5" /></span>}
                {delivered ? "הפקס נמסר בהצלחה" : scene === "queued" ? "מתחילים את השליחה" : "שולחים את הפקס"}
              </div>
              <div className="space-y-1"><p dir="ltr" className="text-right text-[10px] tabular-nums">{delivered ? 2 : scene === "page-sent" ? 1 : 0} / 2</p><div className="h-1.5 overflow-hidden bg-muted"><motion.div initial={{ width: "8%" }} animate={{ width: delivered ? "100%" : scene === "page-sent" ? "60%" : scene === "sending" ? "25%" : "8%" }} transition={{ duration: 1 }} className={cn("h-full", delivered ? "bg-success" : "bg-brand")} /></div></div>
              <FaxDemoTransmissionLog index={index} />
              {delivered ? <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[9px] text-success"><Mail className="size-3" />אישור מסירה</span>
                <span className="rounded-full border border-border bg-background px-2 py-1 text-[9px] font-semibold">לתשלום <bdi dir="ltr">{price}</bdi></span>
              </motion.div> : null}
            </motion.div> : null}
          </motion.div> : <motion.div key="checkout" initial={{ opacity: 0, y: 16, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }} className="flex h-full min-h-0 items-center justify-center rounded-lg bg-background/55 p-1">
            <div className="w-full max-w-64 space-y-2 rounded-xl border border-border bg-card p-3 shadow-sm">
                <p className="text-center text-[11px] font-semibold">הפקס נמסר. נשאר רק לשלם.</p>
                <div className="flex justify-center rounded-lg bg-muted/30 px-1 py-1 [&_[role=group]]:w-full [&_[role=group]]:flex-nowrap [&_[role=group]>span]:min-w-0 [&_[role=group]>span]:w-auto [&_[role=group]>span]:flex-1 [&_img]:h-auto [&_img]:max-w-full"><PaymentMethodBadges includeCreditCard /></div>
                <motion.div animate={{ borderColor: scene === "wallet" ? "var(--brand)" : "var(--border)", backgroundColor: scene === "wallet" ? "var(--brand-subtle)" : "var(--card)" }} className="flex items-center justify-between rounded-lg border px-3 py-1.5">
                  <span className="text-xs font-medium">bit</span><span className={cn("flex size-4 items-center justify-center rounded-full border", scene === "wallet" ? "border-brand text-brand" : "border-border")}>{scene === "wallet" ? <Check className="size-3" /> : null}</span>
                </motion.div>
                <motion.div animate={{ scale: scene === "wallet" ? 0.97 : 1 }} className="rounded-md bg-primary px-3 py-1.5 text-center text-[11px] font-medium text-primary-foreground">תשלום מאובטח</motion.div>
              <p className="flex items-center justify-center gap-1 text-[9px] text-muted-foreground"><LockKeyhole className="size-3" />סליקה באמצעות PayMe</p>
            </div>
          </motion.div>}
        </AnimatePresence>
      </div>
    </div>
  )
}

function FaxDemoTransmissionLog({ index }: { index: number }) {
  const viewport = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = viewport.current
    const rows = content.current
    if (!container || !rows) return
    const followLatest = () => container.scrollTo({ top: container.scrollHeight, behavior: "smooth" })
    followLatest()
    // Wrapped lines can change height when the illustration is resized.
    const observer = new ResizeObserver(followLatest)
    observer.observe(rows)
    return () => observer.disconnect()
  }, [index])

  return (
    <div className="space-y-1">
      <p className="text-[9px] text-muted-foreground">יומן שידור</p>
      <div ref={viewport} data-demo-log className="h-20 min-h-20 max-h-20 shrink-0 overflow-x-hidden overflow-y-auto overscroll-contain rounded-md border border-border bg-card/60 p-2 text-[9px] leading-[14px] [&_p]:m-0">
        <div ref={content} data-demo-log-rows className="flex flex-col justify-start gap-0.5 [&>p]:shrink-0">
          <p className="text-muted-foreground">בקשת השליחה התקבלה.</p>
          {index >= 7 ? <motion.p initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="text-muted-foreground">מתחברים לפקס של הנמען…</motion.p> : null}
          {index >= 8 ? <motion.p initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="text-muted-foreground">נשלח עמוד 1 מתוך 2.</motion.p> : null}
          {index >= 9 ? <motion.p initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="font-medium text-success">הפקס נמסר בהצלחה.</motion.p> : null}
        </div>
      </div>
    </div>
  )
}
