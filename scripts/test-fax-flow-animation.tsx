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
  assert.equal(getFaxDemoFrame(FAX_DEMO_DURATION).scene, "upload")
  assert.equal(getFaxDemoFrame(FAX_DEMO_DURATION * 4 + 900).progress, 0.5)
  assert.equal(getFaxDemoFrame(-1).scene, "wallet")
})

test("chapter navigation reaches upload, number, confirmation, transmission and payment", () => {
  assert.deepEqual(FAX_DEMO_CHAPTERS.map(({ beat }) => getFaxDemoFrame(getFaxDemoBeatStart(beat)).scene), ["upload", "recipient", "confirmation", "queued", "checkout"])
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

test("miniature matches the live flow: upload disappears on selection and the file starts on the right", () => {
  assert.match(renderBeat(0), /בחרו מסמך או תמונה/)
  for (const index of [1, 2, 3, 6, 9]) {
    const html = renderBeat(index)
    assert.doesNotMatch(html, /בחרו מסמך או תמונה|border-dashed/)
    const stackClass = html.match(/data-demo-summary-stack="true" class="([^"]+)"/)?.[1]
    assert.match(stackClass ?? "", /col-start-1/)
  }
})

test("animated guide contains only the labelled card and logo, without surrounding UI", () => {
  const html = renderToStaticMarkup(<FaxFlowAnimation quote={quote} />)
  assert.match(html, /role="img"/)
  assert.match(html, /aria-label="הדגמה:/)
  assert.match(html, /src="\/fax-direct-logo.png"/)
  assert.match(html, /alt="fax.direct"/)
  assert.doesNotMatch(html, /ככה שולחים|הדמיה בלבד|aria-pressed|<button|השהיית ההדגמה|הפעלת ההדגמה מחדש|aria-live|<iframe/)
  const wrapperClass = html.match(/<div[^>]+class="([^"]+)"/)?.[1]
  assert.equal(wrapperClass, "@container/fax-demo min-w-0")
  for (const beat of FAX_DEMO_BEATS) assert.ok(!html.includes(beat.caption), "no caption beneath the card")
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

test("transmission log has tight top-aligned rows and a constant height as entries arrive", () => {
  for (const index of [6, 7, 8, 9]) {
    const html = renderBeat(index)
    const logClass = html.match(/data-demo-log="true" class="([^"]+)"/)?.[1].replaceAll("&amp;", "&")
    assert.match(logClass ?? "", /flex h-20 flex-col justify-start gap-0\.5/)
    assert.match(logClass ?? "", /leading-\[14px\]/)
    assert.match(logClass ?? "", /\[&_p\]:m-0/)
    assert.doesNotMatch(logClass ?? "", /min-h-|justify-between|justify-evenly|space-y-/)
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
