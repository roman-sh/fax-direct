// Run with: node --import tsx --test scripts/test-heartbeat-preview.tsx
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"
import test from "node:test"
import { build } from "esbuild"
import React from "react"
import { renderToStaticMarkup } from "react-dom/server"

const bundle = await build({
  stdin: {
    contents: 'export { TextEffect } from "./src/components/motion-primitives/text-effect"; export { FaxLogMessage } from "./src/components/fax-flow/fax-log-message";',
    resolveDir: new URL("..", import.meta.url).pathname, loader: "tsx",
  },
  bundle: true, write: false, packages: "external", platform: "node", format: "cjs", jsx: "automatic",
})
const module = { exports: {} as typeof import("../src/components/motion-primitives/text-effect") & typeof import("../src/components/fax-flow/fax-log-message") }
new Function("require", "module", "exports", bundle.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports)
const { TextEffect, FaxLogMessage } = module.exports

test("RTL character animation leaves the period after an intact multi-digit number in RTL flow", () => {
  const message = "נשלחו 12 עמודים מתוך 15."
  const html = renderToStaticMarkup(<TextEffect as="span" per="char" dir="rtl">{message}</TextEffect>)
  assert.match(html, /<span class="sr-only">נשלחו 12 עמודים מתוך 15\.<\/span>/)
  // No LTR word wrapper can pull the sentence's period ahead of the number.
  assert.doesNotMatch(html, /dir="ltr"/)
  assert.match(html, /<span dir="rtl" class="inline-block whitespace-pre"><span[^>]*>12<\/span><\/span>/)
  assert.match(html, /<span dir="rtl" class="inline-block whitespace-pre"><span[^>]*>15<\/span><span[^>]*>\.<\/span><\/span>/)
})

test("RTL adaptation preserves Latin and decimal runs without absorbing final punctuation", () => {
  const html = renderToStaticMarkup(<TextEffect as="span" per="char" dir="rtl">{"דוח PDF במחיר 5.90."}</TextEffect>)
  assert.match(html, /<span[^>]*>PDF<\/span>/)
  assert.match(html, /<span[^>]*>5\.90<\/span><span[^>]*>\.<\/span>/)
})

test("live log messages use the upstream flying effect with bounded layout and full accessible text", async () => {
  const source = await readFile(new URL("../src/components/fax-flow/fax-log-message.tsx", import.meta.url), "utf8")
  assert.match(source, /import \{ TextEffect \} from "@\/components\/motion-primitives\/text-effect"/)
  assert.match(source, /per="char"\s+dir=\{dir\}/)
  assert.match(source, /hidden: \{ opacity: 0, x: -600 \}/)
  const html = renderToStaticMarkup(<FaxLogMessage message="נשלח עמוד 1 מתוך 2." dir="rtl" />)
  assert.match(html, /min-w-0 flex-1 overflow-clip whitespace-pre-wrap/)
  assert.match(html, /<span class="sr-only">נשלח עמוד 1 מתוך 2\.<\/span>/)
  assert.match(html, /translateX\(-600px\)/)
  const delivery = await readFile(new URL("../src/components/fax-flow/fax-delivery-status-step.tsx", import.meta.url), "utf8")
  assert.match(delivery, /<FaxLogMessage message=\{entry.message\} dir=\{dir\} \/>/)
  assert.match(delivery, /key=\{entry.id\}/)
  assert.doesNotMatch(delivery, /renderLogMessage|renderMessage/)
})

test("preview uses the live presentation without distortion or the old green highlight", async () => {
  const source = await readFile(new URL("../src/app/dev/heartbeat-preview.tsx", import.meta.url), "utf8")
  assert.match(source, /<FaxDeliveryStatusStep/)
  assert.doesNotMatch(source, /renderLogMessage|distortion|heartbeat-preview.css|data-heartbeat|\["messages", "progress"\]/)
  const css = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8")
  assert.doesNotMatch(css, /fax-log-message-flash/)
  await assert.rejects(readFile(new URL("../src/app/dev/heartbeat-preview.css", import.meta.url)), { code: "ENOENT" })
})
