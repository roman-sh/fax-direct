// Run with: node --import tsx --test scripts/test-why-choose-us.tsx
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"
import test from "node:test"
import { build } from "esbuild"
import React from "react"
import { renderToStaticMarkup } from "react-dom/server"

const bundle = await build({
  stdin: {
    contents: 'export { WhyChooseUs } from "./src/components/why-choose-us"; export { PaymentMethodBadges } from "./src/components/payment-method-badges";',
    resolveDir: new URL("..", import.meta.url).pathname,
    loader: "tsx",
  },
  bundle: true, write: false, packages: "external", platform: "node", format: "cjs", jsx: "automatic",
  plugins: [{ name: "standalone-image", setup(builder) {
    builder.onResolve({ filter: /^next\/image$/ }, () => ({ path: "image", namespace: "standalone-image" }))
    builder.onLoad({ filter: /.*/, namespace: "standalone-image" }, () => ({ resolveDir: new URL("..", import.meta.url).pathname, contents: 'import { createElement } from "react"; export default function Image(props) { return createElement("img", props) }' }))
  } }],
})
const module = { exports: {} as typeof import("../src/components/why-choose-us") & typeof import("../src/components/payment-method-badges") }
new Function("require", "module", "exports", bundle.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports)
const { WhyChooseUs, PaymentMethodBadges } = module.exports
const html = renderToStaticMarkup(<WhyChooseUs />)
const expectedFeatures = ["registration", "subscription", "payment-methods", "after-delivery", "resolution", "live-log", "confirmation-copy"]

test("comparison keeps the navbar anchor and title without a redundant subtitle in server HTML", () => {
  assert.match(html, /<section id="why-us" aria-labelledby="why-us-title"/)
  assert.match(html, /<h2 id="why-us-title"[^>]*>למה פקס דיירקט\?</)
  assert.doesNotMatch(html, /לשליחה חד־פעמית, בלי הרשמה ובלי מנוי/)
  assert.match(html, /פקס דיירקט/)
  assert.match(html, /שירותי פקס אחרים/)
  assert.doesNotMatch(html, /Shadcnspace|Other tools|faxonline|Faxly|(?:src|href)="https?:\/\//i)
})

test("section shows only the heading above the comparison, without a slogan or decorative font", async () => {
  const heading = html.indexOf('id="why-us-title"')
  const card = html.indexOf('data-comparison-card="true"')
  assert.ok(heading >= 0 && card > heading)
  assert.doesNotMatch(html.slice(heading, card), /<p\b|<img\b|<svg\b/)
  assert.doesNotMatch(html, /data-comparison-tagline|data-slogan-lettering|fax-direct-slogan|חוויה של פעם בחיים/)
  const source = await readFile(new URL("../src/components/why-choose-us.tsx", import.meta.url), "utf8")
  assert.doesNotMatch(source, /next\/font|fontVariationSettings/)
})

test("both columns contain the same seven paired features with short, paragraph-free rows", () => {
  const columns = html.split(/data-comparison-column="(?:ours|others)"/).slice(1)
  assert.equal(columns.length, 2)
  for (const column of columns) {
    assert.deepEqual([...column.matchAll(/data-comparison-feature="([^"]+)"/g)].map((match) => match[1]), expectedFeatures)
    const rows = [...column.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)]
    assert.equal(rows.length, 7)
    for (const [, row] of rows) {
      const text = row.replace(/<[^>]*>/g, "").trim()
      assert.ok(text.length < 90, `comparison should stay concise: ${text}`)
      assert.doesNotMatch(row, /<p\b/)
      assert.match(row, /aria-hidden="true"/, "check/cross icons are decorative")
    }
  }
})

test("short personal-details copy and inline wallet logos replace the email explanation and extra text line", () => {
  const ours = html.split('data-comparison-column="ours"')[1].split('data-comparison-column="others"')[0]
  assert.match(ours, /אין צורך בפרטים אישיים/)
  assert.match(ours, /תשלום ב־<bdi dir="ltr">bit<\/bdi>/)
  const wallets = ours.match(/data-comparison-feature="payment-methods"[\s\S]*?<\/li>/)?.[0] ?? ""
  for (const name of ["bit", "Apple Pay", "Google Pay"]) assert.ok(wallets.includes(`alt="${name}"`))
  assert.match(wallets, /inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1/)
  assert.match(wallets, /inline-flex h-4 shrink-0/)
  assert.doesNotMatch(wallets, /\bblock\b|h-6|w-14|rounded|border|bg-/)
  assert.doesNotMatch(ours, /הדוא״ל לבחירתכם|בלי להזין פרטי אשראי/)
  assert.match(ours, /תשלום חד־פעמי, בלי מנוי/)
  assert.match(ours, /תשלום רק לאחר המסירה/)
  assert.doesNotMatch(ours, /לא אוספים|אין אפשרות לשלם בכרטיס|ללא מידע אישי/)
})

test("comparison uses the requested 200/100 DPI wording and includes a fax copy with email confirmation", () => {
  assert.match(html, /רזולוציה גבוהה · <bdi dir="ltr"[^>]*>200 DPI<\/bdi>/)
  assert.match(html, /רזולוציה נמוכה · <bdi dir="ltr"[^>]*>100 DPI<\/bdi>/)
  assert.doesNotMatch(html, /204×196|שדרוג איכות|Fine/)
  assert.match(html, /יומן שידור בזמן אמת/)
  assert.match(html, /אישור בדוא״ל עם עותק הפקס/)
  assert.match(html, /אישור בדוא״ל בלבד/)
})

test("responsive comparison prioritizes our column and shares row heights on desktop", () => {
  assert.ok(html.indexOf('data-comparison-column="ours"') < html.indexOf('data-comparison-column="others"'))
  assert.match(html, /dir="rtl" data-comparison-card/)
  assert.match(html, /--comparison-rows:8/)
  assert.match(html, /grid-cols-1[^\"]*md:grid-cols-2/)
  assert.equal((html.match(/md:grid-rows-subgrid/g) ?? []).length, 2)
  assert.equal((html.match(/md:row-span-\(--comparison-rows\)/g) ?? []).length, 2)
  assert.equal((html.match(/role="list"/g) ?? []).length, 2)
})

test("reference sizing, padding and cool palette are scoped to a full-width card below the heading", () => {
  const wrapper = html.match(/data-comparison-card="true"[^>]*>/)?.[0] ?? ""
  assert.match(wrapper, /max-w-239/)
  assert.match(wrapper, /rounded-\[1\.5rem\]/)
  assert.match(wrapper, /--card:#ffffff/)
  assert.match(wrapper, /--foreground:#090b13/)
  assert.match(wrapper, /--primary:#050914/)
  const ours = html.match(/data-comparison-column="ours"[^>]*>/)?.[0] ?? ""
  assert.match(ours, /--background:#050914/)
  assert.match(ours, /--foreground:#e5e7eb/)
  assert.doesNotMatch(ours, /\bdark\b/, "the site-wide warm dark palette must not override the reference")
  assert.match(html, /grid-cols-1[^\"]*md:gap-x-6/)
  assert.equal((html.match(/rounded-2xl p-6/g) ?? []).length, 2)
  assert.equal((html.match(/items-start gap-3 text-base leading-6/g) ?? []).length, 14)
  assert.equal((html.match(/text-xl leading-8 font-medium sm:text-2xl/g) ?? []).length, 2)
  assert.match(html, /-right-64 -bottom-48[^\"]*size-116[^\"]*bg-white\/50 opacity-50 blur-3xl/)
  assert.match(html, /max-w-6xl flex-col gap-6 sm:gap-8/)
  assert.ok(html.indexOf('id="why-us-title"') < html.indexOf('data-comparison-card="true"'))
  assert.doesNotMatch(html, /md:grid-cols-\[minmax\(0,1fr\)_minmax\(0,2fr\)\]/)
})

test("default wallet badges retain existing checkout/FAQ assets, dimensions and optional card badge", () => {
  const defaults = renderToStaticMarkup(<PaymentMethodBadges includeCreditCard />)
  assert.match(defaults, /aria-label="כרטיס אשראי"/)
  assert.match(defaults, /src="\/payment-methods\/bit.svg" alt="bit" width="34" height="19"/)
  assert.match(defaults, /src="\/payment-methods\/apple-pay.svg" alt="Apple Pay" width="50" height="22"/)
  assert.match(defaults, /src="\/payment-methods\/google-pay.svg" alt="Google Pay" width="54" height="22"/)
  assert.doesNotMatch(defaults, /-light\.svg|brightness-0|invert/)
  const compact = renderToStaticMarkup(<PaymentMethodBadges compact onDark />)
  assert.match(compact, /bit-light.svg" alt="bit" width="24" height="14"/)
  assert.match(compact, /google-pay-light.svg" alt="Google Pay" width="39" height="16"/)
  assert.match(compact, /class="brightness-0 invert"/)
  assert.doesNotMatch(compact, /כרטיס אשראי|w-14|h-6|border|rounded/)
})

test("dark-surface wallet variants preserve the original vector artwork and Google's colored mark", async () => {
  const readAsset = (file: string) => readFile(new URL(`../public/payment-methods/${file}`, import.meta.url), "utf8")
  const bit = await readAsset("bit.svg")
  const google = await readAsset("google-pay.svg")
  assert.equal(await readAsset("bit-light.svg"), bit.replace("fill:#00353b", "fill:#29dce6"))
  assert.equal(await readAsset("google-pay-light.svg"), google.replaceAll('fill="#3C4043"', 'fill="#ffffff"'))
})

test("comparison border is a clipped decorative effect, not a full-card moving overlay", async () => {
  assert.match(html, /aria-hidden="true" class="comparison-card-beam"/)
  const css = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8")
  const beam = css.match(/\.comparison-card-beam\s*\{([^}]+)\}/)?.[1] ?? ""
  assert.match(beam, /pointer-events: none/)
  assert.match(beam, /padding: 2px/)
  assert.match(beam, /mask-composite: exclude/)
  assert.match(beam, /animation: comparison-border-turn 4s linear infinite/)
})
