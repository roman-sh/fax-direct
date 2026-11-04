// Run with: node --import tsx --test scripts/test-fax-flow-animation.tsx
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"
import test from "node:test"
import { build } from "esbuild"
import React from "react"
import { renderToStaticMarkup } from "react-dom/server"

import { FAX_DEMO_BEATS, FAX_DEMO_CHAPTERS, FAX_DEMO_DURATION, getFaxDemoBeatStart, getFaxDemoFrame } from "../src/components/fax-flow/fax-flow-animation-timeline"

// Next's image loader is a framework boundary. For standalone SSR, retain the
// real badge component and assets but render its Image as an ordinary img.
const bundle = await build({
  entryPoints: [new URL("../src/components/fax-flow/fax-flow-animation.tsx", import.meta.url).pathname],
  bundle: true, write: false, packages: "external", platform: "node", format: "cjs", jsx: "automatic",
  plugins: [{ name: "standalone-image", setup(builder) {
    builder.onResolve({ filter: /^next\/image$/ }, () => ({ path: "image", namespace: "standalone-image" }))
    builder.onLoad({ filter: /.*/, namespace: "standalone-image" }, () => ({ resolveDir: new URL("..", import.meta.url).pathname, contents: 'import { createElement } from "react"; export default function Image(props) { return createElement("img", props) }' }))
  } }],
})
const module = { exports: {} as typeof import("../src/components/fax-flow/fax-flow-animation") }
new Function("require", "module", "exports", bundle.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports)
const { FaxAnimationScene, FaxFlowAnimation } = module.exports

const quote = { amount: "27.50", currency: "ILS" as const }
const renderBeat = (index: number) => renderToStaticMarkup(<FaxAnimationScene frame={getFaxDemoFrame(getFaxDemoBeatStart(index))} quote={quote} />)
const renderAt = (elapsed: number) => renderToStaticMarkup(<FaxAnimationScene frame={getFaxDemoFrame(elapsed)} quote={quote} />)

test("every beat has its own duration and advances exactly at its boundary", () => {
  FAX_DEMO_BEATS.forEach((beat, index) => {
    const start = getFaxDemoBeatStart(index)
    assert.equal(getFaxDemoFrame(start).scene, beat.scene)
    assert.equal(getFaxDemoFrame(start).progress, 0)
    assert.equal(getFaxDemoFrame(start + beat.duration - 1).scene, beat.scene)
    assert.equal(getFaxDemoFrame(start + beat.duration).index, (index + 1) % FAX_DEMO_BEATS.length)
  })
})

test("looping ends at wallet selection and restarts without previewing the thank-you", () => {
  assert.equal(getFaxDemoFrame(FAX_DEMO_DURATION).scene, "document")
  assert.equal(getFaxDemoFrame(FAX_DEMO_DURATION * 4 + 900).progress, 0.5)
  assert.equal(getFaxDemoFrame(-1).scene, "wallet")
})

test("chapter navigation reaches document, number, confirmation, transmission and payment", () => {
  assert.deepEqual(FAX_DEMO_CHAPTERS.map(({ beat }) => getFaxDemoFrame(getFaxDemoBeatStart(beat)).scene), ["document", "recipient", "confirmation", "queued", "checkout"])
})

test("every frame renders inert artwork, never a real form, checkout or API action", () => {
  for (const [index, beat] of FAX_DEMO_BEATS.entries()) {
    const html = renderBeat(index)
    assert.ok(html.includes(`data-fax-demo-scene="${beat.scene}"`))
    assert.doesNotMatch(html, /<(?:input|button|iframe|form|a)\b/)
    assert.doesNotMatch(html, /(?:src|href)="https?:\/\//)
  }
})

test("confirmation precedes a checked acknowledgment and send press", () => {
  assert.match(renderBeat(3), /data-demo-acknowledged="false"/)
  assert.match(renderBeat(4), /data-demo-acknowledged="true"/)
  assert.match(renderBeat(5), /data-demo-action="send"/)
  assert.match(renderBeat(3), /תשלום לאחר המסירה/)
  assert.match(renderBeat(3), /₪27\.50/)
})

test("transmission log builds in order, followed by delivery and only then checkout", () => {
  const queued = renderBeat(6)
  assert.match(queued, /בקשת השליחה התקבלה/)
  assert.doesNotMatch(queued, /נשלח עמוד 1|הפקס נמסר בהצלחה|סליקה באמצעות PayMe/)
  assert.match(renderBeat(7), /מתחברים לפקס של הנמען/)
  assert.match(renderBeat(8), /נשלח עמוד 1 מתוך 2/)
  assert.match(renderBeat(9), /הפקס נמסר בהצלחה/)
  assert.match(renderBeat(9), /אישור מסירה/)
  const checkout = renderBeat(10)
  assert.match(checkout, /הפקס נמסר. נשאר רק לשלם/)
  assert.doesNotMatch(checkout, /₪|27\.50|text-lg/)
  assert.match(checkout, /סליקה באמצעות PayMe/)
  for (const wallet of ["bit", "Apple Pay", "Google Pay"]) assert.ok(checkout.includes(`alt="${wallet}"`))
  for (const index of FAX_DEMO_BEATS.keys()) {
    assert.doesNotMatch(renderBeat(index), /התשלום הושלם|תודה שבחרתם/)
  }
})

test("document and phone share a top-aligned stack with a fixed small gap", () => {
  for (const index of [3, 4, 5, 6, 7, 8, 9]) {
    const html = renderBeat(index)
    const stackClass = html.match(/data-demo-summary-stack="true" class="([^"]+)"/)?.[1]
    assert.match(stackClass ?? "", /flex min-w-0 flex-col gap-2 self-start/)
    assert.match(stackClass ?? "", /col-start-1/)
    assert.match(html, /content-start/)
    assert.doesNotMatch(stackClass ?? "", /justify-between|justify-evenly/)
    assert.doesNotMatch(html, /row-start-2|row-span-2/)
  }
})

test("a dragged page arrives from the left before filename and page details are revealed", () => {
  const arriving = renderAt(300)
  assert.match(arriving, /data-demo-dragged-document="true"/)
  assert.match(arriving, /translateX\(-[\d.]+cqw\)/)
  assert.match(arriving, /lucide-mouse-pointer-2/)
  assert.doesNotMatch(arriving, /מסמך.pdf|2 עמודים|data-demo-document-summary/)
  const dropped = renderAt(1400)
  assert.match(dropped, /data-demo-document-summary="true"/)
  assert.match(dropped, /מסמך.pdf|2 עמודים/)
  assert.doesNotMatch(dropped, /data-demo-dragged-document/)
})

test("released document stays on the right, never a second upload control", () => {
  for (const index of [1, 2, 3, 6, 9]) {
    const html = renderBeat(index)
    assert.match(html, /מסמך.pdf/)
    assert.doesNotMatch(html, /בחרו מסמך או תמונה|או גררו|בחירת המסמך|border-dashed/)
    const stackClass = html.match(/data-demo-summary-stack="true" class="([^"]+)"/)?.[1]
    assert.match(stackClass ?? "", /col-start-1/)
  }
})

test("animated guide contains only the card and logo, with accessible playback but no visible demo label", () => {
  const html = renderToStaticMarkup(<FaxFlowAnimation quote={quote} />)
  assert.match(html, /role="img"/)
  assert.match(html, /aria-label="הדגמה:/)
  assert.match(html, /src="\/fax-direct-logo.png"/)
  assert.match(html, /alt="fax.direct"/)
  assert.match(html, /role="button" tabindex="0"/)
  assert.match(html, /aria-pressed="false"/)
  assert.match(html, /aria-label="השהיית הדגמת שליחת פקס"/)
  assert.doesNotMatch(html, /data-demo-label|הדגמת שליחה|ככה שולחים|הדמיה בלבד|<button|הפעלת ההדגמה מחדש|aria-live|<iframe/)
  const wrapperClass = html.match(/<div[^>]+class="([^"]+)"/)?.[1]
  assert.match(wrapperClass ?? "", /^@container\/fax-demo min-w-0 cursor-pointer/)
  for (const beat of FAX_DEMO_BEATS) assert.ok(!html.includes(beat.caption), "no caption beneath the card")
})

test("miniature keeps its fixed 3D tilt on a plain CSS wrapper outside Motion", async () => {
  const html = renderToStaticMarkup(<FaxFlowAnimation quote={quote} />)
  const illustration = html.match(/<div[^>]*data-demo-illustration="true"[^>]*>/)?.[0] ?? ""
  assert.match(illustration, /pointer-events-none select-none/)
  assert.match(illustration, /perspective\(1200px\)/)
  assert.match(illustration, /rotateZ\(-4deg\)/)
  assert.match(illustration, /rotateY\(8deg\)/)
  assert.match(illustration, /scale\(0\.86\)/)
  const source = await readFile(new URL("../src/components/fax-flow/fax-flow-animation.tsx", import.meta.url), "utf8")
  assert.match(source, /<div aria-hidden="true" data-demo-illustration/)
  assert.doesNotMatch(source, /<motion\.div[^>]*data-demo-illustration/)
  for (const index of FAX_DEMO_BEATS.keys()) {
    assert.doesNotMatch(renderBeat(index), /data-demo-label|הדגמת שליחה/)
  }
})

test("every scene keeps the opening height with a fixed header and responsive stage", () => {
  for (const index of FAX_DEMO_BEATS.keys()) {
    const html = renderBeat(index)
    const stageClass = html.match(/data-demo-stage="true" class="([^"]+)"/)?.[1]
    assert.equal(stageClass, "relative h-[21rem] overflow-hidden p-3 @min-[360px]/fax-demo:h-[16rem]")
    const headerClass = html.match(/data-demo-header="true" class="([^"]+)"/)?.[1]
    assert.match(headerClass ?? "", /\bh-12\b/)
    assert.doesNotMatch(headerClass ?? "", /min-h-/)
    assert.doesNotMatch(html, /min-h-60|min-h-\[14rem\]/, "later panels cannot impose their old growing minimums")
  }
})

test("transmission log scrolls inside a fixed, non-shrinking viewport with natural compact rows", () => {
  for (const index of [6, 7, 8, 9]) {
    const html = renderBeat(index)
    const logClass = html.match(/data-demo-log="true" class="([^"]+)"/)?.[1].replaceAll("&amp;", "&")
    assert.match(logClass ?? "", /h-20 min-h-20 max-h-20 shrink-0/)
    assert.match(logClass ?? "", /overflow-x-hidden overflow-y-auto/)
    assert.match(logClass ?? "", /leading-\[14px\]/)
    assert.match(logClass ?? "", /\[&_p\]:m-0/)
    const rowsClass = html.match(/data-demo-log-rows="true" class="([^"]+)"/)?.[1].replaceAll("&amp;", "&").replaceAll("&gt;", ">")
    assert.match(rowsClass ?? "", /flex flex-col justify-start gap-0\.5/)
    assert.match(rowsClass ?? "", /\[&>p\]:shrink-0/)
    assert.doesNotMatch(rowsClass ?? "", /justify-between|justify-evenly|space-y-/)
  }
})

test("demo follows the latest log row and remounts progress at loop boundaries", async () => {
  const source = await readFile(new URL("../src/components/fax-flow/fax-flow-animation.tsx", import.meta.url), "utf8")
  assert.match(source, /container\.scrollTo\(\{ top: container\.scrollHeight, behavior: "smooth" \}\)/)
  assert.match(source, /new ResizeObserver\(followLatest\)/)
  assert.match(source, /observer\.disconnect\(\)/)
  assert.match(source, /key=\{Math\.floor\(elapsed \/ FAX_DEMO_DURATION\)\}/)
  assert.match(source, /setElapsed\(\(value\) => value \+ delta\)/)
  assert.match(renderBeat(6), /style="width:8%"/)
  assert.doesNotMatch(renderAt(FAX_DEMO_DURATION), /data-demo-log|style="width:100%"/)
})

test("tap, Enter and Space toggle playback without advancing the paused timeline", async () => {
  // Exercise the real component handlers/effects, with a controlled clock and
  // hook boundary. No DOM, browser, fax session or real timer is involved.
  const playback = await build({
    stdin: { contents: 'export { FaxFlowAnimation } from "./src/components/fax-flow/fax-flow-animation"; export * as harness from "test-hooks";', resolveDir: new URL("..", import.meta.url).pathname, loader: "tsx" },
    bundle: true, write: false, packages: "external", platform: "node", format: "cjs", jsx: "automatic",
    plugins: [{ name: "playback-hooks", setup(builder) {
      builder.onResolve({ filter: /^(react|test-hooks)$/ }, () => ({ path: "hooks", namespace: "playback" }))
      builder.onLoad({ filter: /.*/, namespace: "playback" }, () => ({ contents: `
        let slots=[], cursor=0, pending=[];
        export function useState(initial) { const i=cursor++; if (!(i in slots)) slots[i]=initial; return [slots[i], value=>{slots[i]=typeof value === "function" ? value(slots[i]) : value}]; }
        export function useRef(initial) { const i=cursor++; return slots[i] ??= {current:initial}; }
        export function useId() { return "playback-test"; }
        export function useEffect(callback,deps) { const i=cursor++, previous=slots[i]; if (!previous || deps.some((value,j)=>!Object.is(value,previous.deps[j]))) { previous?.cleanup?.(); const slot=slots[i]={deps}; pending.push(()=>{slot.cleanup=callback()}); } }
        export function render(callback) { cursor=0; pending=[]; return callback(); }
        export function effects() { pending.forEach(callback=>callback()); pending=[]; }
        export function unmount() { slots.forEach(slot=>slot?.cleanup?.()); }
      ` }))
      builder.onResolve({ filter: /^next\/image$/ }, () => ({ path: "image", namespace: "playback-image" }))
      builder.onLoad({ filter: /.*/, namespace: "playback-image" }, () => ({ contents: 'export default function Image() { return null }' }))
    } }],
  })
  const loaded = { exports: {} as { FaxFlowAnimation: typeof FaxFlowAnimation; harness: { render: <T>(callback: () => T) => T; effects: () => void; unmount: () => void } } }
  new Function("require", "module", "exports", playback.outputFiles[0].text)(createRequire(import.meta.url), loaded, loaded.exports)
  const { harness, FaxFlowAnimation: Playback } = loaded.exports
  let tick: (() => void) | undefined
  const advance = () => {
    assert.ok(tick, "playback timer is running")
    tick()
  }
  let now = 0
  const originals = ["window", "document", "IntersectionObserver", "performance"].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const)
  Object.defineProperties(globalThis, {
    window: { configurable: true, value: { setInterval(callback: () => void) { tick = callback; return 1 }, clearInterval() { tick = undefined } } },
    document: { configurable: true, value: { visibilityState: "visible", addEventListener() {}, removeEventListener() {} } },
    IntersectionObserver: { configurable: true, value: class { constructor(private callback: (entries: { isIntersecting: boolean }[]) => void) {} observe() { this.callback([{ isIntersecting: true }]) } disconnect() {} } },
    performance: { configurable: true, value: { now: () => now } },
  })
  try {
    const render = () => harness.render(() => Playback({ quote }))
    let root = render()
    root.props.ref.current = {}
    harness.effects()
    root = render()
    harness.effects()
    assert.ok(tick, "visible demo starts its timer")
    now = 500
    advance()
    root = render()
    harness.effects()
    const frame = () => JSON.stringify(root.props.children.props.children.props.children.props.children.props.children.props.frame)
    const beforePause = frame()
    root.props.onClick()
    root = render()
    harness.effects()
    assert.equal(root.props["aria-pressed"], true)
    assert.equal(tick, undefined)
    assert.equal(frame(), beforePause)
    now = 10_000
    let prevented = false
    root.props.onKeyDown({ key: "Enter", preventDefault() { prevented = true } })
    root = render()
    harness.effects()
    assert.equal(prevented, true)
    assert.equal(root.props["aria-pressed"], false)
    assert.equal(frame(), beforePause, "resuming does not include time spent paused")
    now += 100
    advance()
    root = render()
    harness.effects()
    assert.notEqual(frame(), beforePause)
    root.props.onKeyDown({ key: " ", preventDefault() {} })
    root = render()
    harness.effects()
    assert.equal(root.props["aria-pressed"], true)
    assert.equal(tick, undefined)
  } finally {
    harness.unmount()
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else Reflect.deleteProperty(globalThis, key)
    }
  }
})

test("homepage flow and dev previews share the initial animation without embedding it elsewhere", async () => {
  const preview = await readFile(new URL("../src/app/dev/cards/page.tsx", import.meta.url), "utf8")
  assert.match(preview, /id="fax-animation"/)
  assert.match(preview, /<UploadPreview showControls=\{false\}\s*\/>/)
  assert.match(preview, /introPreview=\{phase === "empty" \? <FaxFlowAnimation quote=\{QUOTE\}/)
  const sheet = await readFile(new URL("../src/components/fax-sheet.tsx", import.meta.url), "utf8")
  assert.match(sheet, /introPreview=\{<FaxFlowAnimation quote=\{props.price\}/, "initial loading view includes the animation")
  assert.match(sheet, /introPreview=\{!hasStarted \? <FaxFlowAnimation quote=\{price\}/, "restored document skips the animation")
  assert.doesNotMatch(sheet, /howItWorks=|<HowItWorks[^>]+inline/)
  assert.doesNotMatch(await readFile(new URL("../src/app/page.tsx", import.meta.url), "utf8"), /FaxFlowAnimation/, "animation lives in the flow, not duplicated on the page")
})
