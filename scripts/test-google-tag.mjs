// Run with: node --test scripts/test-google-tag.mjs
// Execute the real inline bootstrap in an isolated VM, without network requests.
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"
import { runInNewContext } from "node:vm"

const layout = await readFile(new URL("../src/app/layout.tsx", import.meta.url), "utf8")
const tagId = layout.match(/const GOOGLE_ADS_TAG_ID = "([^"]+)"/)?.[1]
const bootstrap = layout.match(/<Script id="google-ads" strategy="afterInteractive">\s*\{`([\s\S]*?)`\}/)?.[1]
assert.equal(tagId, "AW-18341849674")
assert.ok(bootstrap, "root layout must include the site-wide base tag")
const script = bootstrap.replaceAll("${GOOGLE_ADS_TAG_ID}", tagId)
const clarityId = layout.match(/const CLARITY_PROJECT_ID = "([^"]+)"/)?.[1]
const clarityBootstrap = layout.match(/<Script id="microsoft-clarity" strategy="afterInteractive">\s*\{`([\s\S]*?)`\}/)?.[1]
assert.ok(clarityId)
assert.ok(clarityBootstrap)
const clarityScript = clarityBootstrap.replaceAll("${CLARITY_PROJECT_ID}", clarityId)

function environment(hostname, dataLayer) {
  const scripts = []
  const window = { location: { hostname }, ...(dataLayer ? { dataLayer } : {}) }
  const document = {
    getElementById(id) { return scripts.find((element) => element.id === id) ?? null },
    createElement(tag) { assert.equal(tag, "script"); return {} },
    getElementsByTagName(tag) {
      assert.equal(tag, "script")
      return [{ parentNode: { insertBefore(element) { scripts.push(element) } } }]
    },
    head: { appendChild(element) { scripts.push(element) } },
  }
  return { window, document, scripts }
}

test("production hostname queues only base initialization and loads Google's script asynchronously", () => {
  const context = environment("fax.direct")
  runInNewContext(script, context)
  assert.equal(context.scripts.length, 1)
  assert.equal(context.scripts[0].src, "https://www.googletagmanager.com/gtag/js?id=AW-18341849674")
  assert.equal(context.scripts[0].async, true)
  assert.deepEqual(Array.from(context.window.dataLayer, (args) => args[0]), ["js", "config"])
  assert.equal(context.window.dataLayer[1][1], tagId)
  assert.doesNotMatch(script, /['"](?:conversion|purchase)['"]|transaction_id|send_to/)
})

test("localhost, dev Worker and lookalike domains cannot load either tracker or queue tracking", () => {
  for (const hostname of ["localhost", "127.0.0.1", "fax-direct-dev.shmigelsky.workers.dev", "fax.direct.example.com"]) {
    const context = environment(hostname)
    runInNewContext(script, context)
    runInNewContext(clarityScript, context)
    assert.equal(context.scripts.length, 0, hostname)
    assert.equal(context.window.dataLayer, undefined, hostname)
    assert.equal(context.window.gtag, undefined, hostname)
    assert.equal(context.window.clarity, undefined, hostname)
  }
})

test("Clarity still loads asynchronously on the production hostname", () => {
  const context = environment("fax.direct")
  runInNewContext(clarityScript, context)
  assert.equal(context.scripts.length, 1)
  assert.equal(context.scripts[0].src, `https://www.clarity.ms/tag/${clarityId}`)
  assert.equal(context.scripts[0].async, 1)
  assert.equal(typeof context.window.clarity, "function")
})

test("existing data layer is preserved and replay cannot load or configure the tag twice", () => {
  const dataLayer = [{ existing: true }]
  const context = environment("fax.direct", dataLayer)
  runInNewContext(script, context)
  runInNewContext(script, context)
  assert.equal(context.window.dataLayer, dataLayer)
  assert.equal(dataLayer.length, 3)
  assert.deepEqual(dataLayer[0], { existing: true })
  assert.equal(context.scripts.length, 1)
})
