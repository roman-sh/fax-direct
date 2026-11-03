"use client"

import { useEffect, useId, useRef, useState } from "react"
import { AnimatePresence, LayoutGroup, MotionConfig, motion } from "motion/react"
import { Check, CheckCircle2, FileText, LoaderCircle, LockKeyhole, Mail, Pause, Phone, Play, RotateCcw, Send, Upload } from "lucide-react"

import { ENTRY_LAYOUT_TRANSITION } from "@/components/fax-flow/entry-motion"
import { FAX_DEMO_CHAPTERS, FAX_DEMO_DURATION, getFaxDemoBeatStart, getFaxDemoFrame } from "@/components/fax-flow/fax-flow-animation-timeline"
import { PaymentMethodBadges } from "@/components/payment-method-badges"
import { Button } from "@/components/ui/button"
import { formatFaxQuote } from "@/lib/format-fax-quote"
import { cn } from "@/lib/utils"
import type { FaxSessionQuote } from "@/shared/session/fax-session.types"

type DemoFrame = ReturnType<typeof getFaxDemoFrame>

/** An inert, miniature illustration. No form, checkout, session or API hooks. */
export function FaxFlowAnimation({ quote }: { quote: FaxSessionQuote }) {
  const [elapsed, setElapsed] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [visible, setVisible] = useState(false)
  const [tabVisible, setTabVisible] = useState(true)
  const root = useRef<HTMLDivElement>(null)
  const id = useId()
  const frame = getFaxDemoFrame(elapsed)
  const chapter = FAX_DEMO_CHAPTERS.findLastIndex(({ beat }) => frame.index >= beat)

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
    if (!playing || !visible || !tabVisible) return
    let last = performance.now()
    const timer = window.setInterval(() => {
      const now = performance.now()
      const delta = now - last
      last = now
      setElapsed((value) => (value + delta) % FAX_DEMO_DURATION)
    }, 100)
    return () => window.clearInterval(timer)
  }, [playing, visible, tabVisible])

  return (
    <div ref={root} dir="rtl" className="@container/fax-demo flex min-w-0 flex-col gap-3 rounded-xl bg-muted/40 p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold">ככה שולחים עם פקס דיירקט</span>
        <span className="text-[10px] text-muted-foreground">הדמיה בלבד</span>
      </div>
      <LayoutGroup id={id}>
        <MotionConfig transition={ENTRY_LAYOUT_TRANSITION}>
          <div role="img" aria-label="הדגמה: העלאת מסמך, הזנת מספר פקס, אישור ושליחה, מעקב ביומן השידור ותשלום רק לאחר מסירה מוצלחת.">
            <div aria-hidden="true">
              <FaxAnimationScene frame={frame} quote={quote} />
            </div>
          </div>
        </MotionConfig>
      </LayoutGroup>
      <div className="grid min-h-9 place-items-center text-center">
        <AnimatePresence mode="wait" initial={false}>
          <motion.p key={frame.caption} initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }} transition={{ duration: 0.18 }} className="text-xs leading-5 text-muted-foreground">
            {frame.caption}
          </motion.p>
        </AnimatePresence>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2">
        <div className="flex flex-wrap gap-1" role="group" aria-label="שלבי ההדגמה">
          {FAX_DEMO_CHAPTERS.map(({ label, beat }, index) => (
            <button key={label} type="button" aria-pressed={chapter === index} onClick={() => setElapsed(getFaxDemoBeatStart(beat))}
              className={cn("rounded-md px-1.5 py-1 text-[10px] transition-colors focus-visible:outline-2 focus-visible:outline-ring", chapter === index ? "bg-brand-subtle text-brand" : "text-muted-foreground hover:bg-card")}>
              {label}
            </button>
          ))}
        </div>
        <div className="flex gap-1">
          <Button type="button" variant="ghost" size="icon-sm" aria-label={playing ? "השהיית ההדגמה" : "המשך ההדגמה"} onClick={() => setPlaying((value) => !value)}>
            {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="הפעלת ההדגמה מחדש" onClick={() => { setElapsed(0); setPlaying(true) }}>
            <RotateCcw className="size-3.5" />
          </Button>
        </div>
      </div>
    </div>
  )
}

/** Exported separately so every frame can be checked without a browser/timer. */
export function FaxAnimationScene({ frame, quote }: { frame: DemoFrame; quote: FaxSessionQuote }) {
  const { index, scene } = frame
  const hasDocument = index >= 1
  const hasRecipient = index >= 3
  const confirming = index >= 3 && index <= 5
  const sending = index >= 6
  const delivered = index >= 9
  const checkout = index >= 10
  const paid = scene === "paid"
  const price = formatFaxQuote(quote)
  const title = checkout ? "תשלום מאובטח" : delivered ? "הפקס נמסר בהצלחה" : sending ? "סטטוס השליחה" : confirming ? "אישור ושליחה" : scene === "recipient" ? "המסמך ומספר הפקס" : "בחירת המסמך"

  return (
    <div data-fax-demo-scene={scene} dir="rtl" className="overflow-hidden rounded-xl border border-border bg-card shadow-lg shadow-foreground/5">
      <div className="flex min-h-12 items-center justify-between gap-2 border-b border-border px-3 py-2">
        <span className="flex min-w-0 items-center gap-1.5 text-[11px] font-semibold">
          {delivered && !checkout ? <CheckCircle2 className="size-4 shrink-0 text-success" /> : checkout ? <LockKeyhole className="size-3.5 shrink-0 text-brand" /> : <Send className="size-3.5 shrink-0 text-brand" />}
          {title}
        </span>
        <span className="shrink-0 text-[9px] text-muted-foreground">פקס דיירקט</span>
      </div>
      <div className="relative min-h-[21rem] p-3 @min-[360px]/fax-demo:min-h-[16rem]">
        <AnimatePresence mode="popLayout" initial={false}>
          {!checkout ? <motion.div key="fax" layout initial={{ opacity: 1 }} exit={{ opacity: 0, scale: 0.96 }} className="grid min-h-[14rem] min-w-0 content-center gap-3 @min-[360px]/fax-demo:grid-cols-[0.9fr_1.1fr]">
            {index < 2 ? <motion.div key="upload" layout initial={false} exit={{ opacity: 0, y: -10 }}
              className={cn("flex min-h-32 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-input bg-muted/30 p-3 text-center", !hasDocument && "col-span-full min-h-56", hasDocument && "@min-[360px]/fax-demo:col-start-1")}>
              <span style={{ transform: scene === "uploading" ? `translateY(${-Math.sin(frame.progress * Math.PI * 2) * 4}px)` : undefined }} className="rounded-xl border border-border bg-card p-2.5 text-brand shadow-sm">
                <Upload className="size-5" />
              </span>
              <span className="text-[11px] font-semibold">בחרו מסמך או תמונה</span>
              <span className="text-[9px] text-muted-foreground">או גררו לכאן קובץ</span>
              {!hasDocument ? <motion.div initial={{ opacity: 0, y: 20, rotate: -8 }} animate={{ opacity: 1, y: 0, rotate: -3 }} transition={{ delay: 0.5, duration: 0.6 }} className="mt-2 flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 shadow-sm">
                <FileText className="size-4 text-brand" /><span className="text-[10px]">מסמך.pdf</span>
              </motion.div> : null}
            </motion.div> : null}
            {hasDocument ? <motion.div key="document" layout layoutId="demo-document" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}
              className={cn("min-w-0 self-start rounded-lg border border-border bg-muted/25 p-2.5", scene === "uploading" ? "@min-[360px]/fax-demo:col-start-2" : "@min-[360px]/fax-demo:col-start-1 @min-[360px]/fax-demo:row-start-1")}>
              <div className="flex items-center gap-2">
                <div className="rounded-lg border border-border bg-card p-2 text-brand"><FileText className="size-4" /></div>
                <div className="min-w-0 flex-1"><p className="truncate text-[11px] font-medium">מסמך.pdf</p><p className="mt-1 text-[9px] text-muted-foreground">2 עמודים · 240 KB</p></div>
                {index >= 2 ? <Check className="size-3.5 shrink-0 text-brand" /> : null}
              </div>
              {scene === "uploading" ? <div className="mt-3 space-y-2"><p className="text-[9px] text-brand">מכינים את המסמך…</p><div className="h-1 overflow-hidden bg-muted"><div style={{ width: `${5 + frame.progress * 95}%` }} className="h-full bg-brand" /></div></div> : null}
            </motion.div> : null}
            {scene === "recipient" ? <motion.div key="phone-input" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="flex min-w-0 flex-col justify-center gap-3 py-4 @min-[360px]/fax-demo:col-start-2 @min-[360px]/fax-demo:row-start-1">
              <span className="text-[11px] font-semibold">מספר הפקס של הנמען</span>
              <motion.div layoutId="demo-phone" className="flex h-11 items-center gap-2 rounded-xl border border-brand bg-card px-2.5 ring-2 ring-brand/20">
                <Phone className="size-4 shrink-0 text-brand" /><span dir="ltr" className="min-w-0 flex-1 text-center font-mono text-xs">{"03-1234567".slice(0, Math.min(10, Math.floor(frame.progress * 15)))}<span className="text-brand">│</span></span>
              </motion.div>
              <span className="text-[9px] text-muted-foreground">מספר בישראל, כולל קידומת.</span>
            </motion.div> : null}
            {hasRecipient ? <motion.div key="phone-summary" layout layoutId="demo-phone" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex min-w-0 items-center gap-2 self-start rounded-lg border border-border bg-muted/25 p-2.5 @min-[360px]/fax-demo:col-start-1 @min-[360px]/fax-demo:row-start-2">
              <span className="rounded-lg border border-border bg-card p-2 text-brand"><Phone className="size-4" /></span>
              <div className="min-w-0"><p className="text-[9px] text-muted-foreground">מספר הפקס של הנמען</p><bdi dir="ltr" className="font-mono text-[11px] font-medium">03-1234567</bdi></div>
            </motion.div> : null}
            {confirming ? <motion.div key="confirm" layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} className="flex min-w-0 flex-col gap-3 rounded-lg border border-border p-3 @min-[360px]/fax-demo:col-start-2 @min-[360px]/fax-demo:row-start-1 @min-[360px]/fax-demo:row-span-2">
              <p className="text-[11px] font-semibold">תשלום לאחר המסירה</p>
              <p className="text-[10px] leading-5 text-muted-foreground">משלמים רק לאחר מסירה מוצלחת. אם הפקס לא יימסר, לא יידרש תשלום.</p>
              <div className="flex items-start gap-2 text-[10px] leading-5">
                <span data-demo-acknowledged={index >= 4} className={cn("mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-[3px] border border-foreground bg-card", index >= 4 && "ring-2 ring-brand/15")}>
                  {index >= 4 ? <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }}><Check className="size-3" strokeWidth={3} /></motion.span> : null}
                </span>
                <span>ברור לי שלאחר המסירה עליי לשלם <bdi dir="ltr" className="whitespace-nowrap font-medium">{price}</bdi>.</span>
              </div>
              <motion.span data-demo-action="send" animate={{ scale: scene === "send" ? 0.95 : 1, opacity: index >= 4 ? 1 : 0.4 }} className="flex w-fit items-center gap-2 rounded-md bg-primary px-3 py-2 text-[11px] font-medium text-primary-foreground"><Send className="size-3.5" />שליחת הפקס</motion.span>
            </motion.div> : null}
            {sending ? <motion.div key="transmission" layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="flex min-w-0 flex-col gap-3 rounded-lg bg-muted/30 p-3 @min-[360px]/fax-demo:col-start-2 @min-[360px]/fax-demo:row-start-1 @min-[360px]/fax-demo:row-span-2">
              <div className={cn("flex items-center gap-1.5 text-[11px] font-semibold", delivered ? "text-success" : "text-brand")}>
                {delivered ? <CheckCircle2 className="size-4 shrink-0" /> : <span style={{ transform: `rotate(${frame.progress * 360}deg)` }}><LoaderCircle className="size-3.5" /></span>}
                {delivered ? "הפקס נמסר בהצלחה" : scene === "queued" ? "מתחילים את השליחה" : "שולחים את הפקס"}
              </div>
              <div className="space-y-1.5"><p dir="ltr" className="text-right text-[10px] tabular-nums">{delivered ? 2 : scene === "page-sent" ? 1 : 0} / 2</p><div className="h-1.5 overflow-hidden bg-muted"><motion.div animate={{ width: delivered ? "100%" : scene === "page-sent" ? "60%" : scene === "sending" ? "25%" : "8%" }} transition={{ duration: 1 }} className={cn("h-full", delivered ? "bg-success" : "bg-brand")} /></div></div>
              <div className="space-y-1.5"><p className="text-[9px] text-muted-foreground">יומן שידור</p><div className="min-h-20 space-y-1.5 rounded-md border border-border bg-card/60 p-2 text-[9px] leading-4">
                <p className="text-muted-foreground">בקשת השליחה התקבלה.</p>
                {index >= 7 ? <motion.p initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="text-muted-foreground">מתחברים לפקס של הנמען…</motion.p> : null}
                {index >= 8 ? <motion.p initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="text-muted-foreground">נשלח עמוד 1 מתוך 2.</motion.p> : null}
                {delivered ? <motion.p initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="font-medium text-success">הפקס נמסר בהצלחה.</motion.p> : null}
              </div></div>
              {delivered ? <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 text-[9px] text-success"><Mail className="size-3" />אישור מסירה</span>
                <span className="rounded-full border border-border bg-background px-3 py-1.5 text-[10px] font-semibold">לתשלום <bdi dir="ltr">{price}</bdi></span>
              </motion.div> : null}
            </motion.div> : null}
          </motion.div> : <motion.div key="checkout" initial={{ opacity: 0, y: 16, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }} className="flex min-h-60 flex-col items-center justify-center gap-4 rounded-lg bg-background/55 p-3">
            <div className="w-full max-w-64 space-y-3 rounded-xl border border-border bg-card p-4 shadow-sm">
              {paid ? <div className="flex flex-col items-center gap-3 py-6 text-center">
                <motion.span initial={{ scale: 0.5 }} animate={{ scale: 1 }} className="flex size-12 items-center justify-center rounded-full bg-success-subtle text-success"><CheckCircle2 className="size-7" /></motion.span>
                <p className="text-sm font-semibold text-success">התשלום הושלם</p><p className="text-[11px] text-muted-foreground">תודה שבחרתם בפקס דיירקט</p>
              </div> : <>
                <div className="text-center"><p className="text-[11px] font-semibold">הפקס נמסר. נשאר רק לשלם.</p><p dir="ltr" className="mt-2 text-lg font-semibold tabular-nums">{price}</p></div>
                <div className="flex justify-center rounded-lg bg-muted/30 px-1 py-2 [&_[role=group]]:w-full [&_[role=group]]:flex-nowrap [&_[role=group]>span]:min-w-0 [&_[role=group]>span]:w-auto [&_[role=group]>span]:flex-1 [&_img]:h-auto [&_img]:max-w-full"><PaymentMethodBadges includeCreditCard /></div>
                <motion.div animate={{ borderColor: scene === "wallet" ? "var(--brand)" : "var(--border)", backgroundColor: scene === "wallet" ? "var(--brand-subtle)" : "var(--card)" }} className="flex items-center justify-between rounded-lg border px-3 py-2">
                  <span className="text-xs font-medium">bit</span><span className={cn("flex size-4 items-center justify-center rounded-full border", scene === "wallet" ? "border-brand text-brand" : "border-border")}>{scene === "wallet" ? <Check className="size-3" /> : null}</span>
                </motion.div>
                <motion.div animate={{ scale: scene === "wallet" ? 0.97 : 1 }} className="rounded-md bg-primary px-3 py-2 text-center text-[11px] font-medium text-primary-foreground">תשלום מאובטח</motion.div>
              </>}
              <p className="flex items-center justify-center gap-1 text-[9px] text-muted-foreground"><LockKeyhole className="size-3" />סליקה באמצעות PayMe</p>
            </div>
          </motion.div>}
        </AnimatePresence>
      </div>
    </div>
  )
}
