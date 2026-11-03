// Run with: node --test scripts/test-payment-thank-you.mjs
// Exercise real storage, observer and checkout wiring with simulated browser
// events. No session/payment API or real browser storage is touched.
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"
import test from "node:test"
import { build } from "esbuild"

const root = new URL("../", import.meta.url).pathname
const bundle = await build({
  stdin: { contents: 'export * from "@/components/fax-flow/use-payment-thank-you"; export * from "@/components/fax-flow/payment-thank-you-storage"; export { PaymentCheckout } from "@/components/fax-flow/payment-checkout";', resolveDir: root, loader: "tsx" },
  bundle: true, write: false, platform: "node", format: "cjs", jsx: "automatic",
  plugins: [{ name: "test-browser", setup(builder) {
    builder.onResolve({ filter: /^react$/ }, () => ({ path: "react", namespace: "test-hooks" }))
    builder.onLoad({ filter: /.*/, namespace: "test-hooks" }, () => ({ contents: 'export const useState=(...a)=>globalThis.thankYouTestHooks.state(...a); export const useEffect=(...a)=>globalThis.thankYouTestHooks.effect(...a); export const useCallback=(...a)=>globalThis.thankYouTestHooks.memo(...a);' }))
    builder.onResolve({ filter: /^react\/jsx-runtime$/ }, () => ({ path: "jsx", namespace: "test-jsx" }))
    builder.onLoad({ filter: /.*/, namespace: "test-jsx" }, () => ({ contents: 'export const jsx=(type,props,key)=>({type,props,key}); export const jsxs=jsx; export const Fragment="fragment";' }))
    builder.onResolve({ filter: /^@\/components\// }, ({ path }) => {
      if (/\/(use-payment-thank-you|payment-thank-you-storage|payment-checkout)$/.test(path)) return
      return { path, namespace: "test-ui" }
    })
    builder.onLoad({ filter: /.*/, namespace: "test-ui" }, () => ({ contents: `
      const c=(name)=>Object.assign(()=>null,{displayName:name});
      export const ViewerDialog=c("ViewerDialog"); export const ViewerDialogHeader=c("ViewerDialogHeader");
      export const Button=c("Button"); export const PaymentStatusMessage=c("PaymentStatusMessage");
      export default c("ButtonLiquid");
      export const usePayment=()=>({state:{status:"idle"},start:async()=>{globalThis.thankYouTestTrace.push("request")}});
    ` }))
  } }],
})

function load() {
  const module = { exports: {} }
  new Function("require", "module", "exports", bundle.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports)
  return module.exports
}

function mount(component, initialProps) {
  const slots = []
  let cursor = 0, dirty = true, value, effects = [], props = initialProps
  const hooks = {
    state(initial) {
      const index = cursor++
      if (!(index in slots)) slots[index] = { value: typeof initial === "function" ? initial() : initial }
      return [slots[index].value, (next) => {
        const result = typeof next === "function" ? next(slots[index].value) : next
        if (!Object.is(slots[index].value, result)) { slots[index].value = result; dirty = true }
      }]
    },
    memo(callback, dependencies) {
      const index = cursor++
      if (!slots[index] || dependencies.some((v, i) => !Object.is(v, slots[index].dependencies[i]))) slots[index] = { dependencies, value: callback }
      return slots[index].value
    },
    effect(callback, dependencies) {
      const index = cursor++
      if (!slots[index] || dependencies.some((v, i) => !Object.is(v, slots[index].dependencies[i]))) {
        slots[index]?.cleanup?.()
        const slot = { dependencies, callback, cleanup: undefined }
        slots[index] = slot
        effects.push(() => { slot.cleanup = callback() })
      }
    },
  }
  function flush() {
    for (let pass = 0; dirty; pass++) {
      assert.ok(pass < 20)
      dirty = false; cursor = 0; effects = []
      globalThis.thankYouTestHooks = hooks
      value = component(props)
      effects.forEach((effect) => effect())
    }
    return value
  }
  flush()
  return {
    flush,
    update(next) { props = { ...props, ...next }; dirty = true; return flush() },
    replayEffects() { slots.filter((slot) => slot.callback).forEach((slot) => { slot.cleanup?.(); slot.cleanup = slot.callback() }); return flush() },
    unmount() { slots.forEach((slot) => slot.cleanup?.()) },
  }
}

async function withBrowser(run, { locking = true, hidden = false, blocked = false } = {}) {
  const names = ["window", "document", "navigator"]
  const saved = names.map((name) => Object.getOwnPropertyDescriptor(globalThis, name))
  const values = new Map()
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
  const win = new EventTarget()
  Object.defineProperty(win, "localStorage", { get() { if (blocked) throw new Error("Storage denied"); return storage } })
  const doc = Object.assign(new EventTarget(), { visibilityState: hidden ? "hidden" : "visible" })
  const locks = new Map()
  const nav = locking ? { locks: { request(key, callback) {
    const next = (locks.get(key) ?? Promise.resolve()).then(callback)
    locks.set(key, next)
    return next
  } } } : {}
  for (const [i, name] of names.entries()) Object.defineProperty(globalThis, name, { value: [win, doc, nav][i], configurable: true })
  globalThis.thankYouTestTrace = []
  const tick = () => new Promise((resolve) => setImmediate(resolve))
  try {
    const api = load()
    await run({ ...api, storage, values, tick, observe: (key, status) => mount(({ key, status }) => api.usePaymentThankYou(key, status), { key, status }),
      visible() { doc.visibilityState = "visible"; doc.dispatchEvent(new Event("visibilitychange")) },
      storageEvent(key) { win.dispatchEvent(Object.assign(new Event("storage"), { key })) },
    })
  } finally {
    names.forEach((name, index) => saved[index] ? Object.defineProperty(globalThis, name, saved[index]) : delete globalThis[name])
    delete globalThis.thankYouTestHooks
    delete globalThis.thankYouTestTrace
  }
}

test("checkout intent waits for paid; WebSocket status update opens once, close and refresh do not reopen", async () => {
  await withBrowser(async ({ observe, storage, paymentThankYouKey, tick }) => {
    const view = observe("fax-A", "pending")
    view.flush().expectPayment()
    assert.equal(storage.getItem(paymentThankYouKey("fax-A")), "awaiting")
    assert.equal(view.flush().open, false)
    view.update({ status: "paid" }); await tick()
    assert.equal(view.flush().open, true)
    assert.equal(storage.getItem(paymentThankYouKey("fax-A")), "shown")
    view.flush().onOpenChange(false)
    assert.equal(view.update({ status: "paid" }).open, false)
    view.unmount()
    const restored = observe("fax-A", "paid"); await tick()
    assert.equal(restored.flush().open, false)
    restored.unmount()
  })
})

test("restored already-paid session consumes pending intent without observing a transition", async () => {
  await withBrowser(async ({ expectPaymentThankYou, observe, tick }) => {
    expectPaymentThankYou("fax-return")
    const view = observe("fax-return", "paid"); await tick()
    assert.equal(view.flush().open, true)
    view.unmount()
  })
})

test("paid sessions without checkout intent, and unpaid or failed attempts, never show thanks", async () => {
  await withBrowser(async ({ observe, tick }) => {
    const old = observe("old-paid", "paid"); await tick()
    assert.equal(old.flush().open, false)
    old.flush().expectPayment(); await tick()
    assert.equal(old.flush().open, false)
    old.unmount()
    for (const status of [null, "initiated", "pending", "failed"]) {
      const view = observe("unpaid", status)
      view.flush().expectPayment(); await tick()
      assert.equal(view.flush().open, false)
      view.unmount()
    }
  })
})

test("different fax sessions are isolated; stale checkout cannot rearm a consumed flag", async () => {
  await withBrowser(async ({ expectPaymentThankYou, takePaymentThankYou, storage, paymentThankYouKey, observe, tick }) => {
    expectPaymentThankYou("fax-old")
    const next = observe("fax-new", "paid"); await tick()
    assert.equal(next.flush().open, false)
    assert.equal(storage.getItem(paymentThankYouKey("fax-old")), "awaiting")
    assert.equal(takePaymentThankYou("fax-old"), true)
    expectPaymentThankYou("fax-old")
    assert.equal(takePaymentThankYou("fax-old"), false)
    next.unmount()
  })
})

test("hidden tab leaves intent untouched until it becomes visible", async () => {
  await withBrowser(async ({ expectPaymentThankYou, observe, tick, visible, storage, paymentThankYouKey }) => {
    expectPaymentThankYou("mobile")
    const view = observe("mobile", "paid"); await tick()
    assert.equal(view.flush().open, false)
    assert.equal(storage.getItem(paymentThankYouKey("mobile")), "awaiting")
    visible(); await tick()
    assert.equal(view.flush().open, true)
    view.unmount()
  }, { hidden: true })
})

test("two visible tabs serialize their claims and only one shows the modal", async () => {
  await withBrowser(async ({ expectPaymentThankYou, observe, tick, storageEvent, paymentThankYouKey }) => {
    expectPaymentThankYou("shared")
    const a = observe("shared", "paid"), b = observe("shared", "paid")
    await tick()
    assert.equal(Number(a.flush().open) + Number(b.flush().open), 1)
    a.flush().onOpenChange(false); b.flush().onOpenChange(false)
    storageEvent(paymentThankYouKey("shared")); await tick()
    assert.equal(a.flush().open || b.flush().open, false)
    a.unmount(); b.unmount()
  })
})

test("unmounted observers cannot consume a queued lock claim", async () => {
  await withBrowser(async ({ expectPaymentThankYou, observe, tick, storage, paymentThankYouKey }) => {
    expectPaymentThankYou("replaced")
    const view = observe("replaced", "paid")
    view.unmount(); await tick()
    assert.equal(storage.getItem(paymentThankYouKey("replaced")), "awaiting")
    const next = observe("replaced", "paid"); await tick()
    assert.equal(next.flush().open, true)
    next.unmount()
  })
})

for (const locking of [true, false]) test(`StrictMode effect replay retains the popup (locking=${locking})`, async () => {
  await withBrowser(async ({ expectPaymentThankYou, observe, tick }) => {
    expectPaymentThankYou("strict")
    const view = observe("strict", "paid")
    view.replayEffects(); await tick()
    assert.equal(view.flush().open, true)
    view.flush().onOpenChange(false)
    view.replayEffects(); await tick()
    assert.equal(view.flush().open, false)
    view.unmount()
  }, { locking })
})

test("disabled localStorage falls back safely without breaking payment or repeating in the tab", async () => {
  await withBrowser(async ({ observe, tick }) => {
    const view = observe("private", "pending")
    assert.doesNotThrow(() => view.flush().expectPayment())
    view.update({ status: "paid" }); await tick()
    assert.equal(view.flush().open, true)
    view.unmount()
    const next = observe("private", "paid"); await tick()
    assert.equal(next.flush().open, false)
    next.unmount()
  }, { blocked: true })
})

test("payment click records intent before starting checkout; closing does not record anything", async () => {
  await withBrowser(async ({ PaymentCheckout }) => {
    const view = mount(PaymentCheckout, {
      payment: null, quote: { amount: "25", currency: "ILS" },
      onCheckoutOpen() { globalThis.thankYouTestTrace.push("intent") },
    })
    view.flush().props.onOpenChange(true)
    assert.deepEqual(globalThis.thankYouTestTrace, ["intent", "request"])
    view.flush().props.onOpenChange(false)
    assert.deepEqual(globalThis.thankYouTestTrace, ["intent", "request"])
    view.unmount()
  })
})

test("standalone UI preview has no real payment observer or storage; live flow keeps the modal outside checkout", async () => {
  const preview = await readFile(new URL("../src/app/dev/payment-thank-you/page.tsx", import.meta.url), "utf8")
  assert.match(preview, /PaymentThankYouDialog/)
  assert.doesNotMatch(preview, /usePaymentThankYou|localStorage|expectPayment|fetch\(/)
  const sheet = await readFile(new URL("../src/components/fax-sheet.tsx", import.meta.url), "utf8")
  assert.match(sheet, /usePaymentThankYou\(session.document\?\.objectKey \?\? null, session.payment\?\.status \?\? null\)/)
  assert.match(sheet, /onCheckoutOpen=\{paymentThankYou.expectPayment\}/)
  assert.match(sheet, /<PaymentThankYouDialog open=\{paymentThankYou.open\}/)
})
