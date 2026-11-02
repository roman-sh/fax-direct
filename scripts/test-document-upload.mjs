// Run with: node --test scripts/test-document-upload.mjs
// Exercise the real coordinator and upload/selection hooks with a minimal hook
// runner. All requests are mocked; no browser, Worker, fax, or payment is used.
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import path from "node:path"
import test from "node:test"
import { build } from "esbuild"

const root = path.resolve(import.meta.dirname, "..")
const entry = path.join(root, "src/components/fax-sheet.tsx")
const names = ["CircleAlert", "FileText", "Phone", "Send", "ArrowLeft", "ArrowRight", "ExternalLink", "Upload", "CardHeading", "DocumentSummary", "formatFileSize", "FaxDeliveryStatusStep", "PaymentStep", "PaymentCheckout", "HowItWorks", "SendFirstStep", "Button", "Card", "CardContent", "Input", "Spinner"]
const result = await build({
  stdin: { contents: `${await readFile(entry, "utf8")}\nexport { HydratedFaxFlow, DocumentStep, RecipientForm, EntryMotion, EntryGuide }`, resolveDir: path.dirname(entry), loader: "tsx" },
  bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic",
  plugins: [{ name: "isolate-coordinator", setup(builder) {
    builder.onResolve({ filter: /^react\/jsx-runtime$/ }, () => ({ path: "jsx", namespace: "jsx" }))
    builder.onLoad({ filter: /.*/, namespace: "jsx" }, () => ({ contents: `export const jsx=(type,props,key)=>({type,props,key}); export const jsxs=jsx; export const Fragment="fragment";` }))
    // Inspect the real animation wiring, without running a DOM or animation
    // scheduler. These tests do not claim to verify visual interpolation.
    builder.onResolve({ filter: /^motion\/react$/ }, () => ({ path: "motion", namespace: "motion" }))
    builder.onLoad({ filter: /.*/, namespace: "motion" }, () => ({ contents: `
      const component=(name)=>Object.assign(()=>null,{displayName:name});
      export const motion={div:component("div"),label:component("label"),p:component("p"),create:(value)=>component(value.displayName || value.name)};
      export const AnimatePresence=component("AnimatePresence");
      export const LayoutGroup=component("LayoutGroup");
      export const MotionConfig=component("MotionConfig");
    ` }))
    builder.onResolve({ filter: /^react$/ }, () => ({ path: "react", namespace: "hooks" }))
    builder.onLoad({ filter: /.*/, namespace: "hooks" }, () => ({ contents: `export const useState=(...a)=>globalThis.uploadTestHooks.state(...a); export const useRef=(...a)=>globalThis.uploadTestHooks.ref(...a); export const useEffect=(...a)=>globalThis.uploadTestHooks.effect(...a); export const useId=()=>globalThis.uploadTestHooks.id();` }))
    builder.onResolve({ filter: /^lucide-react$|^@\/components\// }, (args) => {
      if (/\/(use-document-selection|use-document-upload|document-step|recipient-step|use-recipient-save|entry-motion)$/.test(args.path)) return
      return { path: args.path, namespace: "stubs" }
    })
    builder.onLoad({ filter: /.*/, namespace: "stubs" }, () => ({ contents: [
      ...names.map((name) => `export const ${name} = Object.assign(()=>null,{displayName:"${name}"});`),
      `export const useFaxSession=()=>({});`,
      ...["useFaxSend", "useFaxRetry"].map((name) => `export const ${name}=()=>({state:{status:"idle"},reset(){}});`),
    ].join("\n") } ))
  } }],
})
const { HydratedFaxFlow, DocumentStep, RecipientForm, EntryMotion, EntryGuide } = await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text + "\n//# sourceURL=upload-test-bundle.js").toString("base64")}`)

function mount(component, initialProps) {
  const slots = []
  let cursor = 0, dirty = true, tree, effects = [], props = initialProps
  const hooks = {
    state(initial) {
      const index = cursor++
      if (!(index in slots)) slots[index] = typeof initial === "function" ? initial() : initial
      return [slots[index], (value) => {
        const next = typeof value === "function" ? value(slots[index]) : value
        if (!Object.is(slots[index], next)) { slots[index] = next; dirty = true }
      }]
    },
    ref(initial) { const index = cursor++; return slots[index] ??= { current: initial } },
    id() { return `test-${cursor++}` },
    effect(callback, dependencies) {
      const index = cursor++
      if (!slots[index] || dependencies.some((value, key) => !Object.is(value, slots[index][key]))) {
        slots[index] = dependencies
        effects.push(callback)
      }
    },
  }
  function flush() {
    for (let pass = 0; dirty; pass++) {
      assert.ok(pass < 20, "render settled")
      dirty = false; cursor = 0; effects = []
      globalThis.uploadTestHooks = hooks
      tree = component(props)
      effects.forEach((effect) => effect())
    }
    return tree
  }
  function findWhere(predicate, node = flush()) {
    if (!node || typeof node !== "object") return null
    if (predicate(node)) return node
    for (const child of [node.props?.children].flat(Infinity)) {
      if (child === undefined) continue
      const found = findWhere(predicate, child)
      if (found) return found
    }
    return null
  }
  function find(name) {
    return findWhere((node) => node.type === name || node.type?.displayName === name || node.type?.name === name)
  }
  flush()
  return { find, findWhere, flush, update(next) { props = { ...props, ...next }; dirty = true; flush() } }
}

const metadata = { objectKey: "test", originalName: "sample.pdf", sizeBytes: 123 }
const ready = { ...metadata, status: "ready", format: "pdf", pageCount: 2 }
const processing = { ...metadata, status: "processing" }
const session = (document = null) => ({ document, recipient: null, quote: null, fax: null, payment: null })
const sample = () => new File(["sample"], "sample.pdf", { type: "application/pdf" })
const tick = () => new Promise((resolve) => setImmediate(resolve))
function flow(document = null, initialSession = {}) {
  let accepted = 0
  const props = { session: { ...session(document), ...initialSession }, price: { amount: "25.00", currency: "ILS" }, locale: "he-IL", maxFileBytes: 1024, maxPages: 15, beat: 0, isStartingNewFax: false, onStartNewFax() {} }
  const runner = mount(HydratedFaxFlow, {
    ...props,
    onSessionChange(next) { runner.update({ session: next }) },
    onDocumentUploaded(next) { accepted++; runner.update({ session: next }) },
  })
  return { ...runner, document: () => runner.find("DocumentStep")?.props, recipient: () => runner.find("DocumentStep")?.props.recipientForm?.props, step: () => runner.find("section").props["data-fax-step"], accepted: () => accepted }
}

test("selection uploads once; preparation waits; ready reveals phone in the same card", async () => {
  let calls = 0, respond
  globalThis.fetch = async (_url, options) => { calls++; assert.ok(options.body.get("file") instanceof File); return await new Promise((resolve) => { respond = resolve }) }
  const view = flow()
  const select = view.document().onSelectFile
  select(sample()); select(sample())
  assert.equal(calls, 1)
  assert.equal(view.document().upload.status, "uploading")
  respond({ ok: true, json: async () => session(processing) })
  await tick()
  assert.equal(view.step(), 1)
  assert.equal(view.accepted(), 1)
  view.document().onSelectFile(sample())
  assert.equal(calls, 1)
  view.update({ session: session(ready) })
  assert.equal(view.step(), 2)
  assert.ok(view.recipient())
  assert.equal(view.recipient().compact, true)
  assert.ok(view.find("DocumentStep"))
  await view.document().onContinue()
  assert.equal(view.step(), 2)
  assert.equal(calls, 1)
})

test("invalid type, oversized, empty, and cancelled selections never upload", () => {
  globalThis.fetch = () => { assert.fail("must not upload invalid input") }
  const view = flow()
  for (const file of [new File(["x"], "bad.exe"), new File([new Uint8Array(1025)], "big.pdf"), new File([], "empty.pdf")]) {
    view.document().onSelectFile(file)
    assert.equal(view.document().selection.status, "invalid")
    assert.equal(view.step(), 1)
  }
  view.document().onSelectFile(null)
  assert.equal(view.document().selection.status, "invalid")
})

test("upload failure stays on document and can be retried", async () => {
  let calls = 0
  globalThis.fetch = async () => { calls++; if (calls === 1) throw new Error("offline"); return { ok: true, json: async () => session(ready) } }
  const view = flow()
  view.document().onSelectFile(sample())
  await tick()
  assert.equal(view.step(), 1)
  assert.equal(view.document().upload.status, "error")
  await view.document().onContinue()
  assert.equal(calls, 2)
  assert.equal(view.step(), 2)
})

test("restored preparation advances when ready; failed preparation allows replacement", async () => {
  const view = flow(processing)
  assert.equal(view.step(), 1)
  view.update({ session: session({ ...metadata, status: "failed", error: "INVALID_PDF" }) })
  assert.equal(view.step(), 1)
  globalThis.fetch = async () => ({ ok: true, json: async () => session(ready) })
  view.document().onSelectFile(sample())
  await tick()
  assert.equal(view.step(), 2)
  const restored = flow(processing)
  restored.update({ session: session(ready) })
  assert.equal(restored.step(), 2)
})

test("old ready snapshot cannot advance a replacement while HTTP upload is pending", async () => {
  let respond
  globalThis.fetch = async () => await new Promise((resolve) => { respond = resolve })
  const view = flow(ready)
  view.document().onSelectFile(sample())
  view.update({ session: session(ready) })
  assert.equal(view.step(), 1)
  assert.equal(view.document().document, null)
  respond({ ok: true, json: async () => session(processing) })
  await tick()
  assert.equal(view.step(), 1)
  view.update({ session: session(ready) })
  assert.equal(view.step(), 2)
})

test("delivery lock refuses document replacement", () => {
  globalThis.fetch = () => { assert.fail("must not upload while delivering") }
  const view = flow(ready)
  view.update({ session: { ...session(ready), fax: { status: "sending" } } })
  assert.equal(view.step(), 3)
  assert.equal(view.document(), undefined)
})

test("picker and drop select directly, cancel is harmless, busy drop is ignored", () => {
  const selected = []
  const props = { document: null, storedDocument: null, file: null, selection: { status: "empty" }, upload: { status: "idle" }, maxFileBytes: 1024, maxPages: 15, onSelectFile: (file) => selected.push(file), onContinue() {} }
  const view = mount(DocumentStep, props)
  const file = sample()
  const input = { files: { item: () => file }, value: "selected.pdf" }
  view.find("input").props.onChange({ currentTarget: input })
  assert.deepEqual(selected, [file])
  assert.equal(input.value, "")
  view.find("input").props.onChange({ currentTarget: { files: null, value: "" } })
  assert.equal(selected.length, 1)
  const drop = { preventDefault() {}, dataTransfer: { files: { item: () => file } } }
  view.find("label").props.onDrop(drop)
  assert.equal(selected.length, 2)
  view.update({ document: processing })
  assert.equal(view.find("input").props.disabled, true)
  view.find("label").props.onDrop(drop)
  assert.equal(selected.length, 2)
})

test("ready local file exposes server page count and preview, with no re-upload", () => {
  const view = mount(DocumentStep, { document: ready, storedDocument: null, file: sample(), selection: { status: "valid" }, upload: { status: "idle" }, maxFileBytes: 1024, maxPages: 15, onSelectFile() {}, onContinue() {} })
  assert.equal(view.find("DocumentSummary").props.document.pageCount, 2)
  assert.ok(view.find("Button"))
})

test("initial guide is on the right, upload on the left; ready swaps details right and phone left", () => {
  function detailsPanel(node) {
    if (!node || typeof node !== "object") return null
    if (node.props?.["data-document-details"]) return node
    for (const child of [node.props?.children].flat(Infinity)) {
      const found = detailsPanel(child)
      if (found) return found
    }
    return null
  }
  const view = mount(DocumentStep, { document: null, storedDocument: null, file: null, selection: { status: "empty" }, upload: { status: "idle" }, maxFileBytes: 1024, maxPages: 15, howItWorks: "Guide", onSelectFile() {}, onContinue() {} })
  assert.equal(detailsPanel(view.flush()), null)
  assert.ok(view.findWhere((node) => node.props?.["data-guide-position"] === "inside"))
  assert.match(view.find("label").props.className, /md:col-start-2/)
  assert.equal(view.find("label").props.layout, "position")
  assert.equal(view.find("label").key, "upload")
  assert.equal(view.find("input").props["aria-describedby"], undefined)
  assert.equal(JSON.stringify(view.flush()).includes("פרטי המסמך יופיעו כאן"), false)
  view.update({ file: sample(), selection: { status: "valid" }, upload: { status: "uploading" } })
  assert.equal(detailsPanel(view.flush()).props.layout, "position")
  assert.equal(detailsPanel(view.flush()).key, "document")
  assert.match(view.find("label").props.className, /md:col-start-1/)
  assert.equal(view.findWhere((node) => node.props?.["data-guide-position"] === "inside"), null)
  assert.match(detailsPanel(view.flush()).props.className, /md:col-start-2/)
  assert.ok(view.find("input").props["aria-describedby"])
  view.update({ document: ready, upload: { status: "idle" }, recipientForm: "Phone" })
  assert.match(detailsPanel(view.flush()).props.className, /md:col-start-1/)
  assert.equal(detailsPanel(view.flush()).key, "document", "same Motion element moves rather than remounting")
  assert.equal(view.findWhere((node) => node.key === "upload"), null)
  assert.match(view.findWhere((node) => node.props?.["data-recipient-panel"]).props.className, /md:col-start-2/)
  assert.equal(view.find("Button"), null, "no extra document Continue button")
  assert.doesNotMatch(JSON.stringify(view.flush()), /translate-x-|transition-\[transform/)
})

test("the guide has a shared layout identity inside and below the card", () => {
  const guide = mount(EntryGuide, { inline: true, "data-guide-position": "inside", children: "Guide" })
  const before = guide.findWhere((node) => node.props?.layoutId)
  assert.equal(before.props.layout, true)
  assert.equal(before.props.initial, false)
  assert.match(before.props.className, /md:col-start-1/)
  guide.update({ inline: false, "data-guide-position": "below" })
  const after = guide.findWhere((node) => node.props?.layoutId)
  assert.equal(after.props.layoutId, before.props.layoutId)
  assert.doesNotMatch(after.props.className, /md:col-start/)
  const frame = mount(EntryMotion, { children: "Flow" })
  assert.ok(frame.find("LayoutGroup").props.id)
  assert.equal(frame.find("MotionConfig").props.transition.duration, 0.6)
})

test("panels retain presence during exits and enter with Motion, not CSS layout transforms", () => {
  const view = mount(DocumentStep, { document: ready, storedDocument: null, file: sample(), selection: { status: "valid" }, upload: { status: "idle" }, maxFileBytes: 1024, maxPages: 15, recipientForm: "Phone", onSelectFile() {}, onContinue() {} })
  const recipient = view.findWhere((node) => node.props?.["data-recipient-panel"])
  assert.equal(recipient.props.layout, "position")
  assert.deepEqual(recipient.props.initial, { opacity: 0, y: 20 })
  assert.deepEqual(recipient.props.animate, { opacity: 1, y: 0 })
  assert.ok(recipient.props.exit)
  assert.equal(view.find("AnimatePresence").props.mode, "popLayout")
})

test("guide moves below after selection and stays there through errors and restoration", () => {
  globalThis.fetch = () => { assert.fail("invalid selection must not upload") }
  const view = flow()
  assert.ok(view.document().howItWorks)
  assert.equal(view.findWhere((node) => node.props?.["data-guide-position"] === "below"), null)
  view.document().onSelectFile(new File(["x"], "bad.exe"))
  assert.equal(view.document().howItWorks, undefined)
  assert.ok(view.findWhere((node) => node.props?.["data-guide-position"] === "below"))
  const restored = flow(ready)
  assert.ok(restored.recipient())
  assert.equal(restored.document().howItWorks, undefined)
  assert.ok(restored.findWhere((node) => node.props?.["data-guide-position"] === "below"))
})

test("phone stays editable until Continue; save opens confirmation, never sends a fax", async () => {
  let calls = 0
  globalThis.fetch = async (url, options) => {
    calls++
    assert.equal(url, "/api/session/recipient")
    assert.equal(JSON.parse(options.body).recipient, "03-1234567")
    return { ok: true, json: async () => ({ ...session(ready), recipient: { displayValue: "03-1234567", e164: "+97231234567" }, quote: { amount: "25.00", currency: "ILS" } }) }
  }
  const view = flow(ready)
  view.recipient().onRecipientChange("03-1234567")
  assert.equal(calls, 0)
  assert.equal(view.step(), 2)
  view.recipient().onContinue()
  await tick()
  assert.equal(calls, 1)
  assert.equal(view.step(), 3)
  assert.ok(view.find("SendFirstStep"))
  view.find("SendFirstStep").props.onBack()
  assert.ok(view.recipient(), "Back returns to the combined document and phone card")
  assert.equal(view.document().document.pageCount, 2)
})

test("phone save errors stay in the combined card and may be retried", async () => {
  let calls = 0
  globalThis.fetch = async () => {
    calls++
    return calls === 1
      ? { ok: false, json: async () => ({ message: "Try again" }) }
      : { ok: true, json: async () => ({ ...session(ready), recipient: { displayValue: "03-1234567", e164: "+97231234567" }, quote: { amount: "25.00", currency: "ILS" } }) }
  }
  const view = flow(ready)
  view.recipient().onRecipientChange("03-1234567")
  view.recipient().onContinue()
  await tick()
  assert.equal(view.step(), 2)
  assert.equal(view.recipient().save.status, "error")
  assert.equal(view.recipient().recipient, "03-1234567")
  view.recipient().onContinue()
  await tick()
  assert.equal(calls, 2)
  assert.equal(view.step(), 3)
})

test("duplicate Continue and replacement while saving cannot race the phone request", async () => {
  let calls = 0, respond
  globalThis.fetch = async (url) => {
    assert.equal(url, "/api/session/recipient")
    calls++
    return await new Promise((resolve) => { respond = resolve })
  }
  const view = flow(ready)
  view.recipient().onRecipientChange("03-1234567")
  const confirm = view.recipient().onContinue
  confirm(); confirm()
  view.document().onSelectFile(sample())
  assert.equal(calls, 1)
  assert.equal(view.document().file, null)
  assert.equal(view.document().isLocked, true)
  respond({ ok: true, json: async () => ({ ...session(ready), recipient: { displayValue: "03-1234567", e164: "+97231234567" }, quote: { amount: "25.00", currency: "ILS" } }) })
  await tick()
  assert.equal(view.step(), 3)
})

test("an unchanged normalized number reuses a failed fax without clearing it", () => {
  globalThis.fetch = () => { assert.fail("unchanged recipient should not be saved again") }
  const fax = { status: "failed", pagesSent: 0, pagesSubmitted: 2, error: "UNKNOWN_FAILURE" }
  const view = flow(ready, { fax, recipient: { displayValue: "03-1234567", e164: "+97231234567" }, quote: { amount: "25.00", currency: "ILS" } })
  view.find("FaxDeliveryStatusStep").props.onEditNumber()
  view.recipient().onRecipientChange("+97231234567")
  view.recipient().onContinue()
  assert.equal(view.step(), 3)
  assert.ok(view.find("SendFirstStep"))
})

test("compact phone input accepts Enter only when valid; blur never advances", () => {
  let continued = 0
  const view = mount(RecipientForm, { isActive: false, compact: true, recipient: "", save: { status: "idle" }, onRecipientChange() {}, onContinue() { continued++ } })
  const event = { preventDefault() {} }
  view.find("form").props.onSubmit(event)
  assert.equal(continued, 0)
  assert.equal(view.find("Button").props.disabled, true)
  view.update({ recipient: "03-1234567" })
  view.find("Input").props.onBlur()
  assert.equal(continued, 0)
  view.find("form").props.onSubmit(event)
  assert.equal(continued, 1)
  view.update({ save: { status: "saving" } })
  view.find("form").props.onSubmit(event)
  assert.equal(continued, 1)
  assert.equal(view.find("Input").props.disabled, true)
})
