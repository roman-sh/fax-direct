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

test("looping handles multiple cycles without skipping the start or paid ending", () => {
  assert.equal(getFaxDemoFrame(FAX_DEMO_DURATION).scene, "upload")
  assert.equal(getFaxDemoFrame(FAX_DEMO_DURATION * 4 + 900).progress, 0.5)
  assert.equal(getFaxDemoFrame(-1).scene, "paid")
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
  assert.match(checkout, /₪27\.50/)
  assert.match(checkout, /סליקה באמצעות PayMe/)
  for (const wallet of ["bit", "Apple Pay", "Google Pay"]) assert.ok(checkout.includes(`alt="${wallet}"`))
  assert.match(renderBeat(12), /התשלום הושלם/)
})

test("animated guide is explicitly labelled and offers pause, replay and chapter controls", () => {
  const html = renderToStaticMarkup(<FaxFlowAnimation quote={quote} />)
  assert.match(html, /הדמיה בלבד/)
  assert.match(html, /role="img"/)
  assert.match(html, /aria-label="השהיית ההדגמה"/)
  assert.match(html, /aria-label="הפעלת ההדגמה מחדש"/)
  assert.equal((html.match(/aria-pressed=/g) ?? []).length, 5)
  assert.doesNotMatch(html, /aria-live|<iframe/)
})

test("animation is wired only to the opt-in dev preview, not the homepage or live flow", async () => {
  const preview = await readFile(new URL("../src/app/dev/cards/page.tsx", import.meta.url), "utf8")
  assert.match(preview, /id="fax-animation"/)
  assert.match(preview, /<UploadPreview animatedGuide\s*\/>/)
  assert.match(preview, /animatedGuide \? <FaxFlowAnimation quote=\{QUOTE\}/)
  for (const relative of ["../src/app/page.tsx", "../src/components/fax-sheet.tsx"]) {
    assert.doesNotMatch(await readFile(new URL(relative, import.meta.url), "utf8"), /FaxFlowAnimation/)
  }
})
