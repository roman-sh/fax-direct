// Run with: node --test scripts/test-document-upload.mjs
// Exercise the real coordinator and upload/selection hooks with a minimal hook
// runner. All requests are mocked; no browser, Worker, fax, or payment is used.
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"
import path from "node:path"
import test from "node:test"
import { build } from "esbuild"
import React from "react"
import { renderToString } from "react-dom/server"

const root = path.resolve(import.meta.dirname, "..")
const entry = path.join(root, "src/components/fax-sheet.tsx")
const names = ["CheckCircle2", "Clock", "FilePlus2", "RotateCcw", "DeliveryConfirmationPopover", "FaxLogMessage", "CircleAlert", "CreditCard", "Eye", "FileText", "Phone", "Pencil", "Send", "ArrowLeft", "ArrowRight", "ExternalLink", "Upload", "CardHeading", "ViewerDialog", "ViewerDialogHeader", "PaymentCheckout", "PaymentThankYouDialog", "FaxFlowAnimation", "HowItWorks", "PaymentMethodBadges", "Checkbox", "Label", "Button", "Card", "CardContent", "Input", "Spinner", "LiquidWaveSpinner", "InlinePdfPreview", "SendLayoutDocument", "SendLayoutRecipient", "SendLayoutPayment"]
const result = await build({
  stdin: { contents: `${await readFile(entry, "utf8")}\nexport { HydratedFaxFlow, DocumentStep, FaxDeliveryStatusStep, RecipientForm, RecipientSummary, SendConfirmation, EntryMotion, EntryGuide }; export { DocumentSummary } from "@/components/fax-flow/document-summary"; export { DocumentPreview } from "@/components/fax-flow/document-preview"; export { SummaryAction } from "@/components/fax-flow/summary-action";`, resolveDir: path.dirname(entry), loader: "tsx" },
  bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic",
  plugins: [{ name: "isolate-coordinator", setup(builder) {
    builder.onResolve({ filter: /^react\/jsx-runtime$/ }, () => ({ path: "jsx", namespace: "jsx" }))
    builder.onLoad({ filter: /.*/, namespace: "jsx" }, () => ({ contents: `export const jsx=(type,props,key)=>({type,props,key}); export const jsxs=jsx; export const Fragment="fragment";` }))
    // Inspect the real animation wiring, without running a DOM or animation
    // scheduler. These tests do not claim to verify visual interpolation.
    builder.onResolve({ filter: /^motion\/react$/ }, () => ({ path: "motion", namespace: "motion" }))
    builder.onLoad({ filter: /.*/, namespace: "motion" }, () => ({ contents: `
      const component=(name)=>Object.assign(()=>null,{displayName:name});
      export const motion={div:component("div"),label:component("label"),span:component("span"),p:component("p"),create:(value)=>component(value.displayName || value.name)};
      export const AnimatePresence=component("AnimatePresence");
      export const LayoutGroup=component("LayoutGroup");
      export const MotionConfig=component("MotionConfig");
      export const useIsPresent=()=>globalThis.uploadTestPresent !== false;
    ` }))
    builder.onResolve({ filter: /^@base-ui\/react\/tooltip$/ }, () => ({ path: "tooltip", namespace: "tooltip" }))
    builder.onLoad({ filter: /.*/, namespace: "tooltip" }, () => ({ contents: `
      const component=(name)=>Object.assign(()=>null,{displayName:name});
      export const Tooltip={Root:component("TooltipRoot"),Trigger:component("TooltipTrigger"),Portal:component("TooltipPortal"),Positioner:component("TooltipPositioner"),Popup:component("TooltipPopup")};
    ` }))
    builder.onResolve({ filter: /^react$/ }, () => ({ path: "react", namespace: "hooks" }))
    builder.onLoad({ filter: /.*/, namespace: "hooks" }, () => ({ contents: `export const useState=(...a)=>globalThis.uploadTestHooks.state(...a); export const useRef=(...a)=>globalThis.uploadTestHooks.ref(...a); export const useEffect=(...a)=>globalThis.uploadTestHooks.effect(...a); export const useLayoutEffect=useEffect; export const useMemo=(...a)=>globalThis.uploadTestHooks.memo(...a); export const useId=()=>globalThis.uploadTestHooks.id();` }))
    builder.onResolve({ filter: /^lucide-react$|^@\/components\// }, (args) => {
      if (/\/(use-document-selection|use-document-upload|document-step|document-summary|document-preview|document-details|fax-delivery-status-step|fax-status-messages|use-fax-activity-log|zero-page-delay-storage|recipient-step|recipient-summary|summary-action|send-confirmation|use-recipient-save|use-fax-send|use-fax-retry|entry-motion)$/.test(args.path)) return
      return { path: args.path, namespace: "stubs" }
    })
    builder.onLoad({ filter: /.*/, namespace: "stubs" }, () => ({ contents: [
      ...names.map((name) => `export const ${name} = Object.assign(()=>null,{displayName:"${name}"});`),
      `export const PdfPreviewWarmup = Object.assign(()=>null,{displayName:"PdfPreviewWarmup"});`,
      `export const useFaxSession=()=>globalThis.uploadTestSession ?? ({});`,
      `export const usePaymentThankYou=()=>({open:false,expectPayment(){},onOpenChange(){}});`,
      `export const sendLayoutCardClass="send-layout-card";`,
    ].join("\n") } ))
  } }],
})
const { FaxSheet, HydratedFaxFlow, DocumentStep, DocumentSummary, DocumentPreview, FaxDeliveryStatusStep, RecipientForm, RecipientSummary, SummaryAction, SendConfirmation, EntryMotion, EntryGuide } = await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text + "\n//# sourceURL=upload-test-bundle.js").toString("base64")}`)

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
    memo(callback, dependencies) {
      const index = cursor++
      if (!slots[index] || dependencies.some((value, key) => !Object.is(value, slots[index].dependencies[key]))) {
        slots[index] = { dependencies, value: callback() }
      }
      return slots[index].value
    },
    effect(callback, dependencies) {
      const index = cursor++
      if (!slots[index] || dependencies.some((value, key) => !Object.is(value, slots[index].dependencies[key]))) {
        slots[index]?.cleanup?.()
        const slot = { dependencies, cleanup: undefined }
        slots[index] = slot
        effects.push(() => { slot.cleanup = callback() })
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
  return { find, findWhere, flush, update(next) { props = { ...props, ...next }; dirty = true; flush() }, unmount() { slots.forEach((slot) => slot?.cleanup?.()) } }
}

const metadata = { objectKey: "test", originalName: "sample.pdf", sizeBytes: 123 }
const ready = { ...metadata, status: "ready", format: "pdf", pageCount: 2 }
const processing = { ...metadata, status: "processing" }
const session = (document = null) => ({ document, recipient: null, quote: null, fax: null, payment: null })
const sample = () => new File(["sample"], "sample.pdf", { type: "application/pdf" })
const tick = () => new Promise((resolve) => setImmediate(resolve))

// Keep the existing response fixtures and expose the upload events the browser sends.
let uploadRequest
globalThis.XMLHttpRequest = class {
  upload = {}
  status = 0
  response = null

  open(method, url) {
    this.method = method
    this.url = url
  }

  async send(body) {
    uploadRequest = this
    try {
      const response = await fetch(this.url, { method: this.method, body })
      this.upload.onload?.()
      this.status = response.status ?? (response.ok ? 202 : 400)
      this.response = await response.json()
    } catch {
      // Network errors leave the status at zero. Non-JSON responses leave a null body.
    }
    this.onloadend()
  }
}

async function withClock(run) {
  const originalSet = globalThis.setTimeout, originalClear = globalThis.clearTimeout
  const timers = new Map()
  let time = 0, sequence = 0
  globalThis.setTimeout = (callback, delay) => {
    const id = ++sequence
    timers.set(id, { at: time + delay, callback })
    return id
  }
  globalThis.clearTimeout = (id) => timers.delete(id)
  try {
    await run({
      advance(milliseconds) {
        time += milliseconds
        for (const [id, timer] of [...timers]) {
          if (timer.at <= time && timers.delete(id)) timer.callback()
        }
      },
      pending: () => timers.size,
    })
  } finally {
    globalThis.setTimeout = originalSet
    globalThis.clearTimeout = originalClear
  }
}
function flow(document = null, initialSession = {}) {
  let accepted = 0
  const props = { session: { ...session(document), ...initialSession }, price: { amount: "25.00", currency: "ILS" }, locale: "he-IL", maxFileBytes: 1024, maxPages: 15, beat: 0, isStartingNewFax: false, onStartNewFax() {} }
  const runner = mount(HydratedFaxFlow, {
    ...props,
    onSessionChange(next) { runner.update({ session: next }) },
    onDocumentUploaded(next) { accepted++; runner.update({ session: next }) },
  })
  const documentProps = () => runner.find("DocumentStep")?.props
  return {
    ...runner, document: documentProps,
    recipient: () => documentProps()?.recipientForm?.props,
    summary: () => documentProps()?.recipientSummary?.props,
    confirmation: () => documentProps()?.confirmation?.props,
    step: () => runner.find("section").props["data-fax-step"], accepted: () => accepted,
  }
}

test("split layout uploads supported files and prepares the recipient before sending", async () => {
  const quote = { amount: "25.00", currency: "ILS" }
  const recipient = { displayValue: "077-444-8706", e164: "+972774448706" }
  const source = new File(["image"], "page.png", { type: "image/png" })
  const document = { ...ready, originalName: source.name }
  const uploaded = { ...session({ ...document, status: "processing" }), payment: { isPaid: false } }
  const prepared = { ...uploaded, document }
  const requests = []
  globalThis.fetch = async (url, options) => {
    requests.push(url)
    if (url === "/api/session/document") {
      assert.equal(options.body.get("file").name, source.name)
      return { ok: true, json: async () => uploaded }
    }
    if (url === "/api/session/recipient") {
      assert.equal(JSON.parse(options.body).recipient, "0774448706")
      return { ok: true, json: async () => ({ ...prepared, recipient, quote }) }
    }
    assert.equal(url, "/api/session/fax")
    return { ok: true }
  }
  const view = mount(HydratedFaxFlow, {
    splitLayout: true,
    session: { ...session(), payment: { isPaid: false } },
    price: quote, locale: "he-IL", maxFileBytes: 1024, maxPages: 15, beat: 0,
    onSessionChange(next) { view.update({ session: next }) },
    onDocumentUploaded(next) { view.update({ session: next }) },
  })
  const payment = () => view.find("SendLayoutPayment").props
  assert.equal(payment().canSend, false)
  assert.equal(view.find("PdfPreviewWarmup"), null)
  view.find("SendLayoutRecipient").props.onRecipientChange("0774448706")
  assert.equal(payment().canSend, false)
  assert.deepEqual(requests, [])

  view.find("SendLayoutDocument").props.onFileSelect(source)
  const progress = () => view.find("SendLayoutDocument").props.uploadProgress
  assert.deepEqual(progress(), { phase: "uploading", fraction: 0 })
  uploadRequest.upload.onprogress({ lengthComputable: true, loaded: 2, total: 5 })
  assert.deepEqual(progress(), { phase: "uploading", fraction: 0.4 })
  uploadRequest.upload.onload()
  assert.deepEqual(progress(), { phase: "uploading", fraction: 1 })
  assert.equal(view.find("PdfPreviewWarmup"), null)
  await tick()
  assert.deepEqual(progress(), { phase: "preparing" })
  assert.ok(view.find("PdfPreviewWarmup"))
  assert.equal(payment().canSend, false)
  view.update({ session: prepared })
  assert.deepEqual(progress(), { phase: "ready" })
  assert.equal(view.find("PdfPreviewWarmup"), null)
  assert.equal(payment().canSend, true)
  assert.equal(
    view.find("SendLayoutDocument").props.preview.props.file,
    undefined,
    "converted uploads use the prepared PDF"
  )
  payment().live.onSend()
  assert.deepEqual(requests, ["/api/session/document"], "send still needs a saved recipient and quote")
  assert.equal(await payment().live.onPrepare(), true)
  assert.deepEqual(payment().quote, quote)
  payment().live.onSend()
  await tick()
  assert.deepEqual(requests, ["/api/session/document", "/api/session/recipient", "/api/session/fax"])
  assert.equal(view.find("SendLayoutDocument"), null)
  assert.equal(view.find("DocumentSummary").props.readOnly, true)
  assert.equal(view.find("RecipientSummary").props.onEdit, undefined)
  assert.equal(view.find("FaxDeliveryStatusStep").props.stacked, true)
  assert.equal(view.find("FaxDeliveryStatusStep").props.pageCount, document.pageCount)
})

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
  assert.equal(view.find("label"), null, "the upload target is gone during processing")
  view.find("input").props.onChange({ currentTarget: { files: { item: () => file }, value: "" } })
  assert.equal(selected.length, 2)
})

test("ready local file exposes server page count and preview, with no re-upload", () => {
  const view = mount(DocumentStep, { document: ready, storedDocument: null, file: sample(), selection: { status: "valid" }, upload: { status: "idle" }, maxFileBytes: 1024, maxPages: 15, onSelectFile() {}, onContinue() {} })
  assert.equal(view.find("DocumentSummary").props.document.pageCount, 2)
  assert.ok(view.find("Button"))
})

test("animated upload edge is decorative, initial-only, and yields to disabled and drag states", () => {
  const view = mount(DocumentStep, { document: null, storedDocument: null, file: null, selection: { status: "empty" }, upload: { status: "idle" }, maxFileBytes: 1024, maxPages: 15, onSelectFile() {}, onContinue() {} })
  const border = () => view.findWhere((node) => node.props?.["data-upload-border"])
  assert.equal(border().props["aria-hidden"], "true")
  assert.equal(border().props.className, "fax-upload-border")
  assert.equal(view.find("label").props.htmlFor, view.find("input").props.id)
  assert.doesNotMatch(view.find("label").props.className, /overflow-hidden/, "keyboard focus ring must remain visible")
  view.update({ isRestoring: true })
  assert.equal(border(), null)
  view.update({ isRestoring: false, isLocked: true })
  assert.equal(border(), null)
  view.update({ isLocked: false })
  assert.ok(border())
  const drag = { preventDefault() {}, dataTransfer: {} }
  view.find("label").props.onDragOver(drag)
  assert.equal(drag.dataTransfer.dropEffect, "copy")
  assert.equal(border(), null)
  assert.match(view.find("label").props.className, /border-brand bg-brand-subtle/)
  view.find("label").props.onDragLeave({ currentTarget: { contains: () => false }, relatedTarget: null })
  assert.ok(border())
  view.update({ file: sample(), selection: { status: "valid" }, upload: { status: "uploading" } })
  assert.equal(border(), null)
})

test("upload border CSS confines its animation to a thin non-interactive edge", async () => {
  const css = await readFile(path.join(root, "src/app/globals.css"), "utf8")
  const rule = css.match(/\.fax-upload-border\s*\{([^}]+)\}/)?.[1]
  assert.ok(rule)
  assert.match(rule, /position: absolute/)
  assert.match(rule, /pointer-events: none/)
  assert.match(rule, /padding: 2px/)
  assert.match(rule, /mask:.*content-box/)
  assert.match(rule, /mask-composite: exclude/)
  assert.match(rule, /animation: fax-upload-border-turn 5s linear infinite/)
  assert.match(css, /@property --fax-upload-angle/)
})

test("initial demo stays right and upload left; selection removes both while the document stays right", () => {
  function detailsPanel(node) {
    if (!node || typeof node !== "object") return null
    if (node.props?.["data-document-details"]) return node
    for (const child of [node.props?.children].flat(Infinity)) {
      const found = detailsPanel(child)
      if (found) return found
    }
    return null
  }
  const view = mount(DocumentStep, { document: null, storedDocument: null, file: null, selection: { status: "empty" }, upload: { status: "idle" }, maxFileBytes: 1024, maxPages: 15, introPreview: "Demo", onSelectFile() {}, onContinue() {} })
  assert.equal(detailsPanel(view.flush()), null)
  const intro = view.findWhere((node) => node.props?.["data-intro-preview"])
  assert.match(intro.props.className, /md:col-start-1/)
  assert.equal(intro.props.layoutId, undefined, "demo must not morph into the below-card explanation")
  const introMarkup = JSON.stringify(view.flush())
  assert.ok(introMarkup.indexOf('"data-file-trigger":true') < introMarkup.indexOf('"data-intro-preview":true'), "mobile DOM/reading order starts with upload")
  assert.match(view.find("label").props.className, /md:col-start-2/)
  assert.equal(view.find("label").props.layout, true)
  assert.equal(view.find("label").key, "upload")
  assert.equal(view.find("input").props["aria-describedby"], undefined)
  assert.equal(JSON.stringify(view.flush()).includes("פרטי המסמך יופיעו כאן"), false)
  view.update({ file: sample(), selection: { status: "valid" }, upload: { status: "uploading" } })
  assert.equal(detailsPanel(view.flush()).props.layout, true)
  assert.equal(detailsPanel(view.flush()).key, "document")
  assert.equal(view.find("label"), null)
  assert.equal(view.findWhere((node) => node.props?.["data-intro-preview"]), null)
  assert.match(detailsPanel(view.flush()).props.className, /md:col-start-1/)
  const preparingPosition = detailsPanel(view.flush()).props.className
  assert.ok(view.find("input").props["aria-describedby"])
  view.update({ document: ready, upload: { status: "idle" }, recipientForm: "Phone" })
  assert.match(detailsPanel(view.flush()).props.className, /md:col-start-1/)
  assert.equal(detailsPanel(view.flush()).props.className, preparingPosition, "ready document stays in the same place")
  assert.equal(detailsPanel(view.flush()).key, "document", "same Motion element stays mounted")
  assert.equal(view.findWhere((node) => node.key === "upload"), null)
  assert.match(view.findWhere((node) => node.props?.["data-recipient-panel"]).props.className, /md:col-start-2/)
  assert.equal(view.find("Button"), null, "no extra document Continue button")
  assert.doesNotMatch(JSON.stringify(view.flush()), /translate-x-|transition-\[transform/)
})

test("wave loader covers upload and preparation, retains the real file/status, and stops on ready or error", () => {
  const view = mount(DocumentStep, { document: null, storedDocument: null, file: null, selection: { status: "empty" }, upload: { status: "idle" }, maxFileBytes: 1024, maxPages: 15, onSelectFile() {}, onContinue() {} })
  assert.equal(view.find("LiquidWaveSpinner"), null)
  view.update({ file: sample(), selection: { status: "valid" }, upload: { status: "uploading" } })
  const spinner = view.find("LiquidWaveSpinner")
  assert.equal(spinner.props.size, "sm")
  assert.equal(spinner.props.hideText, true)
  assert.match(spinner.props.className, /text-brand/)
  assert.match(JSON.stringify(view.flush()), /sample.pdf/)
  assert.match(JSON.stringify(view.flush()), /מעלים ושומרים את המסמך/)
  assert.equal(view.find("Spinner"), null, "no second busy spinner in the attachment row")
  view.update({ document: processing, upload: { status: "idle" } })
  assert.ok(view.find("LiquidWaveSpinner"))
  assert.match(JSON.stringify(view.flush()), /בודקים ומכינים את המסמך/)
  view.update({ document: ready })
  assert.equal(view.find("LiquidWaveSpinner"), null)
  view.update({ document: { ...metadata, status: "failed", error: "PROCESSING_FAILED" } })
  assert.equal(view.find("LiquidWaveSpinner"), null)
  assert.ok(view.find("CircleAlert"))
  view.update({ document: null, upload: { status: "error", message: "offline" } })
  assert.equal(view.find("LiquidWaveSpinner"), null)
})

test("entry motion scopes layout IDs and the below-card guide keeps a stable identity", () => {
  const guide = mount(EntryGuide, { "data-guide-position": "below", children: "Guide" })
  const before = guide.findWhere((node) => node.props?.layoutId)
  assert.equal(before.props.layout, true)
  assert.equal(before.props.initial, false)
  assert.doesNotMatch(before.props.className, /md:col-start/)
  guide.update({ children: "Updated guide" })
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
  assert.equal(recipient.props.layout, true)
  assert.deepEqual(recipient.props.initial, { opacity: 0, y: 20 })
  assert.deepEqual(recipient.props.animate, { opacity: 1, y: 0 })
  assert.ok(recipient.props.exit)
  assert.equal(view.find("AnimatePresence").props.mode, "popLayout")
})

test("explanation is below from the start; demo disappears on selection and restored sessions skip it", () => {
  globalThis.fetch = () => { assert.fail("invalid selection must not upload") }
  const view = flow()
  assert.equal(view.document().introPreview.type.displayName, "FaxFlowAnimation")
  assert.ok(view.findWhere((node) => node.props?.["data-guide-position"] === "below"))
  assert.equal(view.find("HowItWorks").props.anchorId, "pricing")
  assert.equal(view.find("HowItWorks").props.inline, undefined)
  view.document().onSelectFile(new File(["x"], "bad.exe"))
  assert.equal(view.document().introPreview, undefined)
  assert.ok(view.findWhere((node) => node.props?.["data-guide-position"] === "below"))
  const restored = flow(ready)
  assert.ok(restored.recipient())
  assert.equal(restored.document().introPreview, undefined)
  assert.ok(restored.findWhere((node) => node.props?.["data-guide-position"] === "below"))
  const preparing = flow(processing)
  assert.equal(preparing.document().introPreview, undefined)
  assert.ok(preparing.findWhere((node) => node.props?.["data-guide-position"] === "below"))
})

test("initial session loading includes a disabled upload, the demo, and the persistent pricing explanation", () => {
  try {
    globalThis.uploadTestSession = { state: { status: "loading" } }
    const view = mount(FaxSheet, { locale: "he-IL", maxFileBytes: 1024, maxPages: 15, price: { amount: "25.00", currency: "ILS" } })
    const step = view.find("DocumentStep").props
    assert.equal(step.isRestoring, true)
    assert.equal(step.introPreview.type.displayName, "FaxFlowAnimation")
    assert.equal(step.introPreview.props.quote.amount, "25.00")
    assert.ok(view.findWhere((node) => node.props?.["data-guide-position"] === "below"))
    assert.equal(view.find("HowItWorks").props.anchorId, "pricing")
    assert.equal(view.find("HowItWorks").props.inline, undefined)
    view.unmount()
  } finally {
    delete globalThis.uploadTestSession
  }
})

test("all file errors offer a guarded picker action; recoverable failures retain retry", () => {
  const cases = [
    { selection: { status: "invalid", message: "unsupported" }, retry: false },
    { upload: { status: "error", message: "offline" }, retry: true },
    { document: { ...processing, status: "failed", error: "INVALID_PDF" }, retry: false },
    { document: { ...processing, status: "failed", error: "PROCESSING_FAILED" }, retry: true },
    { document: { ...processing, status: "failed", error: "TOO_MANY_PAGES" }, file: null, retry: false },
  ]
  for (const state of cases) {
    let opened = 0, retried = 0
    const view = mount(DocumentStep, { document: null, storedDocument: null, file: sample(), selection: { status: "valid" }, upload: { status: "idle" }, maxFileBytes: 1024, maxPages: 15, ...state,
      onSelectFile() { assert.fail("opening or cancelling the picker must not select/upload") }, onContinue() { retried++ } })
    view.find("input").props.ref.current = { click() { opened++ } }
    const replacement = () => view.findWhere((node) => node.type?.displayName === "Button" && node.props.children === "בחרו מסמך אחר")
    const retry = () => view.findWhere((node) => node.type?.displayName === "Button" && node.props.children === "נסו שוב")
    assert.ok(replacement())
    assert.equal(Boolean(retry()), state.retry)
    assert.equal(view.findWhere((node) => node.props?.["data-file-trigger"]), null)
    assert.equal(view.findWhere((node) => node.props?.["data-intro-preview"]), null)
    replacement().props.onClick()
    assert.equal(opened, 1)
    view.find("input").props.onChange({ currentTarget: { files: null, value: "" } })
    if (state.retry) retry().props.onClick()
    assert.equal(retried, Number(state.retry))
    view.update({ isLocked: true })
    assert.equal(replacement().props.disabled, true)
    replacement().props.onClick()
    if (state.retry) { assert.equal(retry().props.disabled, true); retry().props.onClick() }
    assert.equal(opened, 1)
    assert.equal(retried, Number(state.retry))
    view.unmount()
  }
})

test("phone save acknowledgment opens confirmation, never sends a fax", async () => {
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
  assert.ok(view.confirmation())
  assert.ok(view.summary())
  assert.ok(view.find("DocumentStep"), "entry stays mounted during confirmation")
  assert.equal(view.recipient(), undefined)
  view.summary().onEdit()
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
  assert.equal(view.recipient().recipient, "", "failure recovery also clears the local editor")
  view.recipient().onRecipientChange("+97231234567")
  view.recipient().onContinue()
  assert.equal(view.step(), 3)
  assert.ok(view.confirmation())
})

test("compact phone input accepts Enter only when valid", () => {
  let continued = 0
  const view = mount(RecipientForm, { isActive: true, compact: true, recipient: "", save: { status: "idle" }, onRecipientChange() {}, onContinue() { continued++ } })
  const event = { preventDefault() {} }
  view.find("form").props.onSubmit(event)
  assert.equal(continued, 0)
  assert.equal(view.find("Button"), null)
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

function leavePhoneControl(view, inside = false, relatedTarget = null) {
  view.findWhere(node => node.props?.["data-recipient-control"]).props.onBlur({
    currentTarget: { contains: target => inside && target === relatedTarget }, relatedTarget,
  })
}

test("leaving a valid phone control confirms once, including a tap on a non-focusable area", () => {
  let confirmed = 0
  const view = mount(RecipientForm, { compact: true, isActive: true, recipient: "03-1234567", save: { status: "idle" }, onRecipientChange() {}, onContinue() { confirmed++ } })
  leavePhoneControl(view)
  leavePhoneControl(view)
  view.find("form").props.onSubmit({ preventDefault() {} })
  assert.equal(confirmed, 1, "blur, click and Enter share the synchronous save guard")
})

test("moving focus within the phone control does not confirm before the timer", () => {
  let confirmed = 0
  const view = mount(RecipientForm, { compact: true, isActive: true, recipient: "03-1234567", save: { status: "idle" }, onRecipientChange() {}, onContinue() { confirmed++ } })
  leavePhoneControl(view, true, { role: "button" })
  leavePhoneControl(view, true, { role: "input" })
  assert.equal(confirmed, 0)
  view.find("form").props.onSubmit({ preventDefault() {} })
  leavePhoneControl(view)
  assert.equal(confirmed, 1)
})

test("invalid, inactive, saving and legacy phone controls do not confirm on blur", () => {
  let confirmed = 0
  const view = mount(RecipientForm, { compact: true, isActive: true, recipient: "03", save: { status: "idle" }, onRecipientChange() {}, onContinue() { confirmed++ } })
  leavePhoneControl(view)
  assert.equal(view.find("Input").props["aria-invalid"], true)
  assert.equal(confirmed, 0)
  view.update({ recipient: "03-1234567", isActive: false })
  leavePhoneControl(view)
  assert.equal(confirmed, 0)
  view.update({ isActive: true, save: { status: "saving" } })
  leavePhoneControl(view)
  assert.equal(confirmed, 0)
  view.update({ compact: false, save: { status: "idle" } })
  leavePhoneControl(view)
  assert.equal(confirmed, 0, "legacy Back navigation must not also save")
  view.update({ compact: true })
  leavePhoneControl(view, false, { role: "outside-button" })
  assert.equal(confirmed, 1)
})

test("valid phone auto-confirms at 1500ms with no button and uses the latest callback", async () => {
  await withClock((clock) => {
    let confirmed = 0
    const view = mount(RecipientForm, { compact: true, isActive: true, recipient: "03-1234567", save: { status: "idle" }, onRecipientChange() {}, onContinue() { assert.fail("must use latest callback") } })
    assert.equal(view.find("Button"), null)
    assert.equal(clock.pending(), 1)
    clock.advance(1000)
    view.update({ onContinue() { confirmed++ } })
    clock.advance(499)
    assert.equal(confirmed, 0)
    clock.advance(1)
    assert.equal(confirmed, 1)
    clock.advance(5000)
    assert.equal(confirmed, 1)
    view.unmount()
  })
})

test("leaving the field before the timer expires cancels it; Enter cannot save again", async () => {
  await withClock(clock => {
    let confirmed = 0
    const field = mount(RecipientForm, { compact: true, isActive: true, recipient: "03-1234567", save: { status: "idle" }, onRecipientChange() {}, onContinue() { confirmed++ } })
    clock.advance(1499)
    leavePhoneControl(field)
    assert.equal(confirmed, 1)
    assert.equal(clock.pending(), 0)
    field.find("form").props.onSubmit({ preventDefault() {} })
    clock.advance(10000)
    assert.equal(confirmed, 1)
    field.unmount()
  })
})

test("Edit clears only the phone editor; no timer runs until a new valid number is entered", async () => {
  await withClock(async clock => {
    let calls = 0, respond
    globalThis.fetch = async (url, options) => {
      assert.equal(url, "/api/session/recipient")
      assert.equal(JSON.parse(options.body).recipient, "04-1234567")
      calls++
      return await new Promise(resolve => { respond = resolve })
    }
    const view = flow(ready, { recipient: savedRecipient, quote })
    view.summary().onEdit()
    assert.equal(view.recipient().recipient, "")
    assert.equal(view.document().document, ready)
    const field = mount(RecipientForm, view.recipient())
    assert.equal(clock.pending(), 0)
    clock.advance(10000)
    assert.equal(calls, 0)
    assert.equal(view.confirmation(), undefined)
    view.update({ session: { ...session(ready), recipient: savedRecipient, quote } })
    field.update(view.recipient())
    assert.equal(field.find("Input").props.value, "", "socket snapshots must not refill the cleared editor")
    field.find("Input").props.onChange({ currentTarget: { value: "04-1234567" } })
    field.update(view.recipient())
    clock.advance(1499)
    assert.equal(calls, 0)
    clock.advance(1)
    assert.equal(calls, 1)
    assert.equal(view.summary(), undefined, "do not show a saved replacement before acknowledgment")
    field.update(view.recipient())
    leavePhoneControl(field)
    field.find("form").props.onSubmit({ preventDefault() {} })
    assert.equal(calls, 1)
    respond({ ok: true, json: async () => ({ ...session(ready), recipient: { displayValue: "04-1234567", e164: "+97241234567" }, quote }) })
    await tick()
    assert.equal(view.summary().recipient.e164, "+97241234567")
    assert.ok(view.confirmation())
    field.unmount()
  })
})

test("typing restarts the timer; invalid, inactive and unmounted fields never auto-confirm", async () => {
  await withClock((clock) => {
    let confirmed = 0
    const view = mount(RecipientForm, { compact: true, isActive: true, recipient: "03-1234567", save: { status: "idle" }, onRecipientChange() {}, onContinue() { confirmed++ } })
    clock.advance(1400)
    assert.equal(confirmed, 0)
    view.find("Input").props.onChange({ currentTarget: { value: "04-1234567" } })
    view.update({ recipient: "04-1234567" })
    clock.advance(100)
    assert.equal(confirmed, 0)
    clock.advance(1399)
    assert.equal(confirmed, 0)
    clock.advance(1)
    assert.equal(confirmed, 1)
    view.find("Input").props.onChange({ currentTarget: { value: "03-123" } })
    view.update({ recipient: "03-123" })
    view.find("form").props.onSubmit({ preventDefault() {} })
    clock.advance(5000)
    assert.equal(confirmed, 1)
    view.update({ recipient: "03-1234567", isActive: false })
    view.find("form").props.onSubmit({ preventDefault() {} })
    assert.equal(view.find("Button"), null)
    assert.equal(confirmed, 1)
    assert.equal(clock.pending(), 0)
    view.update({ isActive: true })
    assert.equal(clock.pending(), 1)
    view.unmount()
    assert.equal(clock.pending(), 0)
    clock.advance(5000)
    assert.equal(confirmed, 1)
  })
})

test("Enter confirms once; repeated submission and invalid Enter never advance", async () => {
  await withClock((clock) => {
    let confirmed = 0
    const view = mount(RecipientForm, { compact: true, isActive: true, recipient: "03-1234567", save: { status: "idle" }, onRecipientChange() {}, onContinue() { confirmed++ } })
    clock.advance(500)
    view.find("form").props.onSubmit({ preventDefault() {} })
    view.find("form").props.onSubmit({ preventDefault() {} })
    assert.equal(confirmed, 1)
    assert.equal(clock.pending(), 0)
    clock.advance(1500)
    assert.equal(confirmed, 1)
    view.find("Input").props.onChange({ currentTarget: { value: "03" } })
    view.update({ recipient: "03" })
    view.find("form").props.onSubmit({ preventDefault() {} })
    assert.equal(confirmed, 1)
    view.unmount()
  })
})

test("save errors stay editable without a timer retry loop; Enter retries without a button", async () => {
  await withClock((clock) => {
    let confirmed = 0
    const view = mount(RecipientForm, { compact: true, isActive: true, recipient: "03-1234567", save: { status: "idle" }, onRecipientChange() {}, onContinue() { confirmed++ } })
    view.find("form").props.onSubmit({ preventDefault() {} })
    assert.equal(confirmed, 1)
    view.update({ save: { status: "saving" } })
    assert.equal(view.find("Input").props.disabled, true)
    view.find("form").props.onSubmit({ preventDefault() {} })
    assert.equal(confirmed, 1)
    view.update({ save: { status: "error", message: "Try again" } })
    assert.equal(view.find("Input").props.disabled, false)
    assert.equal(view.find("Button"), null)
    clock.advance(10000)
    assert.equal(confirmed, 1)
    view.find("form").props.onSubmit({ preventDefault() {} })
    view.find("form").props.onSubmit({ preventDefault() {} })
    assert.equal(confirmed, 2)
    view.unmount()
  })
})

test("focus leaving the phone control waits for server acknowledgment before moving it and never sends", async () => {
  await withClock(async (clock) => {
    let calls = 0, respond
    globalThis.fetch = async (url) => {
      calls++
      assert.equal(url, "/api/session/recipient")
      return await new Promise((resolve) => { respond = resolve })
    }
    const view = flow(ready)
    view.recipient().onRecipientChange("03-1234567")
    assert.equal(view.recipient().autoConfirm, undefined)
    const field = mount(RecipientForm, view.recipient())
    clock.advance(1000)
    assert.equal(calls, 0)
    field.findWhere(node => node.props?.["data-recipient-control"]).props.onBlur({
      currentTarget: { contains: () => false }, relatedTarget: null,
    })
    assert.equal(calls, 1)
    assert.equal(view.summary(), undefined)
    assert.equal(view.confirmation(), undefined)
    field.update(view.recipient())
    field.find("form").props.onSubmit({ preventDefault() {} })
    assert.equal(calls, 1)
    respond({ ok: true, json: async () => ({ ...session(ready), recipient: { displayValue: "03-1234567", e164: "+97231234567" }, quote: { amount: "25.00", currency: "ILS" } }) })
    await tick()
    assert.ok(view.summary())
    assert.ok(view.confirmation())
    assert.equal(view.recipient(), undefined)
    assert.equal(calls, 1)
    field.unmount()
  })
})

test("replacing the file cancels pending phone confirmation and rejects stale confirmation callbacks", async () => {
  await withClock(async (clock) => {
    let calls = 0
    globalThis.fetch = async (url) => {
      calls++
      assert.equal(url, "/api/session/document")
      return { ok: true, json: async () => session(processing) }
    }
    const view = flow(ready)
    view.recipient().onRecipientChange("03-1234567")
    const field = mount(RecipientForm, view.recipient())
    const staleConfirm = view.recipient().onContinue
    clock.advance(1000)
    view.document().onSelectFile(sample())
    field.unmount()
    staleConfirm()
    await tick()
    clock.advance(5000)
    assert.equal(calls, 1)
    assert.equal(view.summary(), undefined)
  })
})

const savedRecipient = { displayValue: "03-1234567", e164: "+97231234567" }
const quote = { amount: "25.00", currency: "ILS" }

test("phone summary moves below the file without remounting its Motion panel", () => {
  const view = mount(DocumentStep, { document: ready, storedDocument: null, file: null, selection: { status: "empty" }, upload: { status: "idle" }, maxFileBytes: 1024, maxPages: 15, recipientForm: "Phone input", onSelectFile() {}, onContinue() {} })
  const editable = view.findWhere((node) => node.props?.["data-recipient-panel"])
  assert.equal(editable.key, "recipient")
  assert.match(editable.props.className, /md:col-start-2/)
  assert.equal(view.findWhere((node) => node.props?.["data-upload-size"]), null)
  view.update({ recipientSummary: "Saved phone", confirmation: "Checkbox and Send" })
  const saved = view.findWhere((node) => node.props?.["data-recipient-panel"])
  assert.equal(saved.key, editable.key)
  assert.equal(saved.props.layout, true)
  assert.match(saved.props.className, /md:col-start-1/)
  assert.match(saved.props.className, /md:row-start-2/)
  assert.match(view.findWhere((node) => node.props?.["data-document-details"]).props.className, /md:row-start-1/)
  assert.match(view.findWhere((node) => node.props?.["data-confirmation-panel"]).props.className, /md:col-start-2/)
  assert.equal(view.findWhere((node) => node.props?.["data-entry-layout"]).props["data-entry-layout"], "confirmation")
})

test("saved phone uses national formatting and provides an edit action", () => {
  let edits = 0
  const view = mount(RecipientSummary, { recipient: savedRecipient, onEdit() { edits++ } })
  assert.equal(view.find("bdi").props.children, "03-123-4567")
  assert.equal(view.find("SummaryAction").props.label, "שינוי מספר הפקס")
  assert.equal(view.find("SummaryAction").props.text, "עריכה")
  view.find("SummaryAction").props.onClick()
  assert.equal(edits, 1)
})

test("document actions expose labelled preview and replacement buttons, not a delete action", () => {
  let replacements = 0
  const view = mount(DocumentSummary, { document: ready, onReplace() { replacements++ } })
  const preview = view.find("DocumentPreview")
  assert.equal(preview.props.asButton, true)
  assert.equal(preview.props.documentName, ready.originalName)
  const replace = view.find("SummaryAction")
  assert.equal(replace.props.label, "החלפת מסמך")
  assert.equal(replace.props.text, "החלפה")
  assert.equal(replace.props.title, undefined)
  replace.props.onClick()
  assert.equal(replacements, 1)
  assert.ok(view.find("Pencil"))
  view.update({ disabled: true })
  assert.equal(view.find("SummaryAction").props.disabled, true)
  assert.equal(view.find("DocumentPreview").props.disabled, true)

  globalThis.fetch = () => { assert.fail("mounting the preview must not fetch a PDF") }
  const eye = mount(DocumentPreview, { ...preview.props })
  const trigger = eye.find("ViewerDialog").props.trigger
  assert.equal(trigger.type, SummaryAction)
  assert.equal(trigger.props.label, "תצוגה מקדימה")
  assert.equal(trigger.props.title, undefined)
  assert.equal(trigger.props.children.props.className, "size-3.5")
  assert.equal(trigger.props.children.type.displayName, "Eye")
  assert.equal(eye.find("ViewerDialog").props.open, false)
  eye.find("ViewerDialog").props.onOpenChange(true)
  assert.equal(eye.find("ViewerDialog").props.open, true)
})

test("summary actions have compact outline buttons, visible text, immediate tooltips and forwarded dialog props", () => {
  let clicked = 0
  const ref = { current: null }
  const onClick = () => { clicked++ }
  const view = mount(SummaryAction, { label: "תצוגה מקדימה", onClick, ref, "aria-haspopup": "dialog", children: "Eye" })
  const trigger = view.find("TooltipTrigger")
  assert.equal(trigger.props.delay, 0)
  assert.equal(trigger.props.closeDelay, 0)
  const button = trigger.props.render
  assert.equal(button.props.title, undefined)
  assert.equal(button.props["aria-label"], "תצוגה מקדימה")
  assert.equal(button.props["aria-haspopup"], "dialog")
  assert.equal(button.props.ref, ref)
  assert.equal(button.props.variant, "outline")
  assert.equal(button.props.size, "sm")
  assert.match(button.props.className, /h-8/)
  assert.match(button.props.className, /rounded-md/)
  assert.doesNotMatch(button.props.className, /self-stretch|min-h-16|w-12|rounded-none/)
  assert.equal(button.props.children[0], "Eye")
  assert.equal(button.props.children[1].props.children, "תצוגה מקדימה")
  button.props.onClick()
  assert.equal(clicked, 1)
  assert.equal(view.find("TooltipPopup").props.children, "תצוגה מקדימה")
  assert.doesNotMatch(view.find("TooltipPopup").props.className, /duration-|delay-/)
  view.update({ disabled: true })
  assert.equal(view.find("TooltipRoot").props.disabled, true)
  assert.equal(view.find("TooltipTrigger").props.render.props.disabled, true)
  view.update({ label: "שינוי מספר הפקס", text: "עריכה" })
  assert.equal(view.find("TooltipTrigger").props.render.props.children[1].props.children, "עריכה")
  assert.equal(view.find("TooltipTrigger").props.render.props["aria-label"], "שינוי מספר הפקס")
})

test("English filenames stay right aligned and phone form has no extra panel border", () => {
  const summary = mount(DocumentSummary, { document: ready })
  const filename = summary.findWhere((node) => node.props?.title === ready.originalName)
  assert.equal(filename.props.dir, "auto")
  assert.match(filename.props.className, /text-right/)
  const view = mount(DocumentStep, { document: ready, storedDocument: null, file: null, selection: { status: "empty" }, upload: { status: "idle" }, maxFileBytes: 1024, maxPages: 15, recipientForm: "Phone input", onSelectFile() {}, onContinue() {} })
  const panel = view.findWhere((node) => node.props?.["data-recipient-panel"])
  assert.doesNotMatch(panel.props.className, /\bborder\b/)
  const form = mount(RecipientForm, { compact: true, isActive: false, recipient: "", save: { status: "idle" }, onRecipientChange() {}, onContinue() {} })
  assert.ok(form.findWhere((node) => node.props?.className?.includes("focus-within:border-ring")), "actual input keeps its focus styling")
})

test("wallet SVGs contain only transparent wordmarks, without their surrounding frames", async () => {
  const apple = await readFile(path.join(root, "public/payment-methods/apple-pay.svg"), "utf8")
  const google = await readFile(path.join(root, "public/payment-methods/google-pay.svg"), "utf8")
  const bit = await readFile(path.join(root, "public/payment-methods/bit.svg"), "utf8")
  assert.doesNotMatch(apple, /XMLID_[34]_/)
  assert.doesNotMatch(google, /id="(?:Outline|Base_1_)"/)
  assert.doesNotMatch(bit, /<rect/)
  assert.match(bit, /fill:#00353b/)
  assert.match(google, /id="G_Pay_Lockup_1_"/)
  assert.match(apple, /viewBox="17 27 128 56"/)
})

test("phone autofill stays on the card surface, bit has the adjusted size and card artwork is coloured", async () => {
  const css = await readFile(path.join(root, "src/app/globals.css"), "utf8")
  assert.match(css, /\.fax-recipient-input:is\(:autofill, :-webkit-autofill\)/)
  assert.match(css, /box-shadow: 0 0 0 100vmax var\(--card\) inset/)
  const badges = await readFile(path.join(root, "src/components/payment-method-badges.tsx"), "utf8")
  assert.match(badges, /name: "bit"[^\n]+width: 34, height: 19/)
  assert.match(badges, /fill="#E4C580"/)
  assert.doesNotMatch(badges, /import \{ CreditCard \}/)
  const document = mount(DocumentSummary, { document: ready })
  assert.match(document.find("div").props.className, /\bp-3\b/)
  assert.match(document.find("div").props.className, /flex-wrap/)
  const actions = document.findWhere((node) => node.props?.["aria-label"] === "פעולות מסמך")
  assert.match(actions.props.className, /flex-wrap/)
  assert.doesNotMatch(actions.props.className, /divide-|border-s|self-stretch/)
  const phone = mount(RecipientSummary, { recipient: savedRecipient, onEdit() {} })
  assert.match(phone.find("div").props.className, /flex-wrap/)
  assert.doesNotMatch(phone.find("SummaryAction").props.className, /border-s/)
})

test("payment acknowledgment uses the ready-made checkbox with a flat outline and dark tick on white", () => {
  const view = mount(SendConfirmation, { quote, isSending: false, sendError: null, onSend() {} })
  const checkbox = view.find("Checkbox")
  assert.match(checkbox.props.className, /size-5/)
  assert.match(checkbox.props.className, /border-foreground/)
  assert.match(checkbox.props.className, /data-checked:bg-card/)
  assert.match(checkbox.props.className, /data-checked:text-foreground/)
  assert.doesNotMatch(checkbox.props.className, /shadow-|border-2|stroke-/)
  assert.equal(checkbox.props.checked, false)
  checkbox.props.onCheckedChange(true)
  assert.equal(view.find("Checkbox").props.checked, true)
  assert.equal(view.find("Button").props.disabled, false)
  assert.equal(view.find("Label").props.htmlFor, checkbox.props.id)
})

test("failed documents have an explicit choose-another action instead of a disabled upload area", () => {
  const view = mount(DocumentStep, { document: { ...processing, status: "failed", error: "INVALID_PDF" }, storedDocument: null, file: sample(), selection: { status: "valid" }, upload: { status: "idle" }, maxFileBytes: 1024, maxPages: 15, onSelectFile() {}, onContinue() {} })
  const actions = view.findWhere((node) => node.props?.["data-document-recovery"])
  assert.match(JSON.stringify(actions), /בחרו מסמך אחר/)
  assert.doesNotMatch(JSON.stringify(actions), /בחירת מסמך אחר/)
  assert.equal(view.findWhere((node) => node.props?.["data-file-trigger"]), null)
})

test("real rendered phone input suppresses its invalid ring; real checkbox keeps the outlined appearance", async () => {
  // Exercise the actual shared Input/Checkbox classes and Base UI components,
  // not the UI stubs used by the coordinator tests above. No browser is used.
  const bundled = await build({
    stdin: { contents: 'export { RecipientForm } from "@/components/fax-flow/recipient-step"; export { Checkbox } from "@/components/ui/checkbox"; export { LiquidWaveSpinner } from "@/components/shadcn-space/spinner/spinner-10";', resolveDir: root, loader: "tsx" },
    bundle: true, write: false, packages: "external", platform: "node", format: "cjs", jsx: "automatic",
  })
  const module = { exports: {} }
  new Function("require", "module", "exports", bundled.outputFiles[0].text)(createRequire(path.join(root, "package.json")), module, module.exports)
  const phone = renderToString(React.createElement(module.exports.RecipientForm, {
    compact: true, isActive: false, recipient: "", save: { status: "error", message: "יש להזין מספר פקס." }, onRecipientChange() {}, onContinue() {},
  }))
  const input = phone.match(/<input\b[^>]*name="recipient"[^>]*>/)?.[0]
  assert.ok(input)
  assert.match(input, /aria-invalid="true"/)
  assert.match(input, /aria-invalid:ring-0/)
  assert.match(input, /dark:aria-invalid:ring-0/)
  assert.doesNotMatch(input, /aria-invalid:ring-3/)
  assert.match(phone, /focus-within:ring-3/)
  assert.match(phone, /focus-within:ring-destructive/)

  const view = mount(SendConfirmation, { quote, isSending: false, sendError: null, onSend() {} })
  const props = view.find("Checkbox").props
  const checkbox = renderToString(React.createElement(module.exports.Checkbox, { ...props, checked: true }))
  assert.match(checkbox, /aria-checked="true"/)
  assert.match(checkbox, /data-checked:bg-card/)
  assert.match(checkbox, /data-checked:text-foreground/)
  assert.doesNotMatch(checkbox, /data-checked:bg-primary|data-checked:text-primary-foreground|shadow-/)
  assert.match(checkbox, /data-slot="checkbox-indicator"/)

  const waves = renderToString(React.createElement(React.Fragment, null,
    React.createElement(module.exports.LiquidWaveSpinner, { size: "sm", hideText: true, className: "bg-transparent text-brand" }),
    React.createElement(module.exports.LiquidWaveSpinner, { size: "sm", hideText: true, className: "bg-transparent text-brand" }),
  ))
  const clipIds = [...waves.matchAll(/<clipPath id="([^"]+)"/g)].map((match) => match[1])
  assert.equal(clipIds.length, 2)
  assert.notEqual(clipIds[0], clipIds[1], "separate preview spinners must not share SVG clipping IDs")
  for (const id of clipIds) assert.ok(waves.includes(`url(#${id})`))
  assert.match(waves, /viewBox="140 140 220 220"/)
  assert.match(waves, /width="80" height="80"/)
  assert.match(waves, /aria-hidden="true"/)
  assert.doesNotMatch(waves, /Loading assets|Preparing animation|progressbar|aria-valuenow/)
})

test("replacement icon opens the existing picker without uploading or clearing anything", () => {
  let opened = 0
  const view = mount(DocumentStep, { document: ready, storedDocument: null, file: null, selection: { status: "empty" }, upload: { status: "idle" }, maxFileBytes: 1024, maxPages: 15, recipientSummary: "Saved phone", confirmation: "Send", onSelectFile() { assert.fail("opening/cancelling must not select") }, onContinue() {} })
  view.find("input").props.ref.current = { click() { opened++ } }
  assert.equal(view.find("input").props.tabIndex, -1)
  assert.equal(view.findWhere((node) => node.props?.["data-file-trigger"]), null)
  view.find("DocumentSummary").props.onReplace()
  assert.equal(opened, 1)
  view.find("input").props.onChange({ currentTarget: { files: null, value: "" } })
  assert.ok(view.findWhere((node) => node.props?.["data-confirmation-panel"]))
  view.update({ isLocked: true })
  view.find("DocumentSummary").props.onReplace()
  assert.equal(opened, 1)
  assert.equal(view.find("input").props.disabled, true)
})

test("saved phone panel stays mounted on the right throughout document preparation", () => {
  const view = mount(DocumentStep, { document: ready, storedDocument: null, file: null, selection: { status: "empty" }, upload: { status: "idle" }, maxFileBytes: 1024, maxPages: 15, recipientSummary: "Saved phone", confirmation: "Send", onSelectFile() {}, onContinue() {} })
  const summary = view.findWhere((node) => node.props?.["data-recipient-summary"])
  view.update({ document: processing, file: sample(), confirmation: undefined })
  const processingSummary = view.findWhere((node) => node.props?.["data-recipient-summary"])
  assert.equal(processingSummary.key, summary.key)
  assert.equal(processingSummary.props.className, summary.props.className)
  assert.equal(view.findWhere((node) => node.props?.["data-confirmation-panel"]), null)
  assert.equal(view.findWhere((node) => node.props?.["data-file-trigger"]), null)
  view.update({ document: { ...metadata, status: "failed", error: "INVALID_PDF" } })
  assert.ok(view.findWhere((node) => node.props?.["data-recipient-summary"]))
})

test("replacement preserves phone through upload and preparation then returns directly to confirmation", async () => {
  let respond, calls = 0
  globalThis.fetch = async (url) => {
    calls++
    assert.equal(url, "/api/session/document")
    return await new Promise((resolve) => { respond = resolve })
  }
  const view = flow(ready, { recipient: savedRecipient, quote })
  const staleSend = view.confirmation().onSend
  view.document().onSelectFile(sample())
  assert.deepEqual(view.summary().recipient, savedRecipient)
  assert.equal(view.summary().disabled, true)
  assert.equal(view.confirmation(), undefined)
  staleSend()
  assert.equal(calls, 1)
  respond({ ok: true, json: async () => ({ ...session(processing), recipient: savedRecipient }) })
  await tick()
  assert.deepEqual(view.summary().recipient, savedRecipient)
  assert.equal(view.confirmation(), undefined)
  view.update({ session: { ...session({ ...ready, objectKey: "replacement" }), recipient: savedRecipient, quote } })
  assert.equal(view.step(), 3)
  assert.equal(view.recipient(), undefined, "phone does not need a second Continue")
  assert.equal(view.summary().disabled, false)
  assert.ok(view.confirmation())
  const confirmation = mount(SendConfirmation, view.confirmation())
  assert.equal(confirmation.find("Checkbox").props.checked, false)
  assert.equal(calls, 1)
})

test("saved phone survives replacement errors, ready HTTP responses, and processing refresh", async () => {
  let calls = 0
  globalThis.fetch = async () => {
    calls++
    if (calls === 1) throw new Error("offline")
    return { ok: true, json: async () => ({ ...session(ready), recipient: savedRecipient, quote }) }
  }
  const view = flow(ready, { recipient: savedRecipient, quote })
  view.document().onSelectFile(sample())
  await tick()
  assert.equal(view.document().upload.status, "error")
  assert.deepEqual(view.summary().recipient, savedRecipient)
  assert.equal(view.confirmation(), undefined)
  await view.document().onContinue()
  assert.ok(view.confirmation())
  assert.equal(view.recipient(), undefined)

  const restored = flow(processing, { recipient: savedRecipient })
  assert.deepEqual(restored.summary().recipient, savedRecipient)
  restored.update({ session: { ...session(ready), recipient: savedRecipient, quote } })
  assert.ok(restored.confirmation())
  assert.equal(restored.recipient(), undefined)
})

test("replacing a document does not discard or silently approve an unsaved phone edit", async () => {
  globalThis.fetch = async (url) => {
    assert.equal(url, "/api/session/document")
    return { ok: true, json: async () => ({ ...session(ready), recipient: savedRecipient, quote }) }
  }
  const view = flow(ready, { recipient: savedRecipient, quote })
  view.summary().onEdit()
  view.recipient().onRecipientChange("04-1234567")
  view.document().onSelectFile(sample())
  await tick()
  assert.equal(view.confirmation(), undefined)
  assert.equal(view.recipient().recipient, "04-1234567")
  assert.equal(view.summary(), undefined)
})

test("Send is gated by acknowledgment and is inert while its panel exits", () => {
  let sent = 0
  const view = mount(SendConfirmation, { quote, isSending: false, sendError: null, onSend() { sent++ } })
  assert.equal(view.find("Checkbox").props.checked, false)
  view.find("Button").props.onClick()
  assert.equal(sent, 0)
  view.find("Checkbox").props.onCheckedChange(true)
  assert.equal(view.find("Button").props.disabled, false)
  view.find("Button").props.onClick()
  assert.equal(sent, 1)
  view.update({ isSending: true })
  assert.equal(view.find("Button").props.disabled, true)
  assert.equal(view.find("Checkbox").props.disabled, true)
  try {
    globalThis.uploadTestPresent = false
    view.update({ isSending: false })
    assert.equal(view.find("section").props.inert, true)
    view.find("Button").props.onClick()
    assert.equal(sent, 1)
  } finally {
    globalThis.uploadTestPresent = true
  }
})

test("editing phone removes confirmation; stale Send callbacks cannot transmit", async () => {
  globalThis.fetch = () => { assert.fail("editing alone must not send") }
  const view = flow(ready, { recipient: savedRecipient, quote })
  const staleSend = view.confirmation().onSend
  view.summary().onEdit()
  assert.equal(view.confirmation(), undefined)
  assert.ok(view.recipient())
  assert.equal(view.recipient().recipient, "")
  staleSend()
  await tick()
  view.recipient().onRecipientChange(savedRecipient.displayValue)
  view.recipient().onContinue()
  assert.ok(view.confirmation())
  assert.equal(view.recipient(), undefined)
})

test("replacement/cancel and quote snapshots invalidate only the right confirmation", async () => {
  globalThis.fetch = () => { assert.fail("cancel and invalid files should never upload/send") }
  const view = flow(ready, { recipient: savedRecipient, quote })
  const originalKey = view.document().confirmation.key
  view.document().onSelectFile(null)
  assert.equal(view.document().confirmation.key, originalKey)
  view.update({ session: { ...session(ready), recipient: { ...savedRecipient }, quote: { ...quote } } })
  assert.equal(view.document().confirmation.key, originalKey, "identical snapshots preserve acknowledgment")
  view.update({ session: { ...session(ready), recipient: savedRecipient, quote: { ...quote, amount: "30.00" } } })
  assert.notEqual(view.document().confirmation.key, originalKey, "changed price remounts unchecked confirmation")
  const staleSend = view.confirmation().onSend
  view.document().onSelectFile(new File(["bad"], "bad.exe"))
  assert.equal(view.confirmation(), undefined)
  assert.deepEqual(view.summary().recipient, savedRecipient)
  assert.equal(view.summary().disabled, true)
  staleSend()
  await tick()
})

test("Send acknowledgment shows existing transmission UI and duplicate clicks do not resend", async () => {
  let calls = 0, respond
  globalThis.fetch = async (url) => {
    assert.equal(url, "/api/session/fax")
    calls++
    return await new Promise((resolve) => { respond = resolve })
  }
  const view = flow(ready, { recipient: savedRecipient, quote })
  const send = view.confirmation().onSend
  send(); send()
  view.document().onSelectFile(sample())
  assert.equal(calls, 1)
  assert.equal(view.confirmation().isSending, true)
  assert.equal(view.document().file, null)
  assert.equal(view.find("FaxDeliveryStatusStep"), null)
  respond({ ok: true })
  await tick()
  assert.ok(view.find("FaxDeliveryStatusStep"))
  const summaries = view.find("FaxDeliveryStatusStep").props.summaries
  assert.equal(summaries.document.props.document, ready)
  assert.equal(summaries.document.props.readOnly, true)
  assert.equal(summaries.recipient.props.recipient, savedRecipient)
  assert.equal(summaries.recipient.props.onEdit, undefined)
  assert.equal(view.document(), undefined)
})

test("Send errors remain beside checkbox and retry does not create payment", async () => {
  let calls = 0
  globalThis.fetch = async (url) => { assert.equal(url, "/api/session/fax"); return { ok: ++calls > 1 } }
  const view = flow(ready, { recipient: savedRecipient, quote })
  const key = view.document().confirmation.key
  view.confirmation().onSend()
  await tick()
  assert.ok(view.confirmation().sendError)
  assert.equal(view.document().confirmation.key, key)
  view.confirmation().onSend()
  await tick()
  assert.equal(calls, 2)
  assert.ok(view.find("FaxDeliveryStatusStep"))
})

test("already-paid retry needs neither a second payment acknowledgment nor a new sale", async () => {
  const view = flow(ready, { recipient: savedRecipient, payment: { status: "paid", checkoutUrl: null } })
  assert.equal(view.confirmation().isPaid, true)
  const panel = mount(SendConfirmation, { ...view.confirmation() })
  assert.equal(panel.find("Checkbox"), null)
  assert.equal(panel.find("Button").props.disabled, false)
  globalThis.fetch = async (url) => { assert.equal(url, "/api/session/fax/retry"); return { ok: true } }
  view.confirmation().onSend()
  await tick()
  assert.ok(view.find("FaxDeliveryStatusStep"))
})

test("transmission summaries omit all controls but preserve filename, pages and formatted number", () => {
  const document = mount(DocumentSummary, { document: ready, readOnly: true })
  assert.equal(document.find("DocumentPreview"), null)
  assert.equal(document.find("SummaryAction"), null)
  assert.match(JSON.stringify(document.flush()), /sample.pdf/)
  assert.match(JSON.stringify(document.flush()), /2 עמודים/)
  const phone = mount(RecipientSummary, { recipient: savedRecipient })
  assert.equal(phone.find("SummaryAction"), null)
  assert.ok(phone.find("bdi").props["data-clarity-mask"])
})

function deliveryPreview(fax = null, additionalProps = {}) {
  return mount(FaxDeliveryStatusStep, {
    fax, fileSummary: ready.originalName, recipientSummary: savedRecipient.displayValue,
    summaries: { document: "read-only document", recipient: "read-only phone" },
    pageCount: 2, locale: "he-IL", beat: 0, retryState: { status: "idle" },
    isStartingNewFax: false, onRetry() {}, onStartNewFax() {}, onEditNumber() {}, onEditDocument() {},
    ...additionalProps,
  })
}

test("stacked delivery keeps progress above bounded activity and payment alongside the final status", ({ mock }) => {
  mock.timers.enable({ apis: ["setTimeout"] })
  const view = deliveryPreview(null, { stacked: true, summaries: undefined })
  assert.equal(view.find("DocumentDetails"), null)
  const sections = view.find("fragment").props.children
  const header = () => view.find("fragment").props.children[0]
  const headerClass = header().props.className
  assert.match(headerClass, /\bflex-wrap\b/)
  assert.equal(header().props.children[1], null)
  const progress = view.find("FaxPageProgress")
  const activity = view.find("FaxActivityLog")
  assert.ok(sections.includes(progress) && sections.indexOf(progress) < sections.indexOf(activity))
  const log = mount(activity.type, activity.props)
  const box = (rendered) => rendered.findWhere(node => node.props?.["data-fax-activity-box"] !== undefined)
  const boxClass = box(log).props.className
  assert.match(boxClass, /\bbox-content\b.*\bh-24\b/)
  assert.match(log.find("ol").props.className, /\boverflow-y-auto\b/)
  const latestRow = () => log.find("ol").props.children.at(-1)
  const latestMarker = () => latestRow().props.children[0]
  assert.match(latestRow().props.className, /\bgap-0\.5\b/)
  assert.match(latestMarker().props.className, /\bw-3\b/)
  assert.doesNotMatch(latestMarker().props.className, /\binvisible\b/)
  assert.equal(box(mount(activity.type, { ...activity.props, entries: [] })).props.className, boxClass)
  const progressRow = mount(progress.type, progress.props)
  assert.match(progressRow.find("FileText").props.className, /\bsize-4\.5\b/)
  assert.match(progressRow.find("Clock").props.className, /\bsize-4\.5\b/)

  const pay = { type: "preview-payment", props: {} }
  view.update({ fax: { status: "delivered", pagesSent: 2, pagesSubmitted: 2, error: null }, paymentAction: pay })
  assert.ok(view.find("h2"))
  assert.equal(header().props.className, headerClass)
  assert.match(header().props.children[1].props.className, /\bh-7 shrink-0 items-center\b/)
  assert.equal(header().props.children[1].props.children, pay)
  assert.equal(view.find("DeliveryConfirmationPopover"), null, "confirmation lives only in the activity box")
  log.update(view.find("FaxActivityLog").props)
  assert.equal(box(log).props.className, boxClass)
  const footer = () => box(log).props.children[1].props.children
  assert.equal(footer()[1].type.displayName, "DeliveryConfirmationPopover")
  assert.equal(footer()[1].props.inActivityLog, true)
  mock.timers.tick(999)
  assert.doesNotMatch(latestMarker().props.className, /\binvisible\b/)
  assert.match(footer()[0].props.className, /\binvisible\b/)
  mock.timers.tick(1)
  assert.match(latestMarker().props.className, /\bw-3\b.*\binvisible\b/)
  assert.doesNotMatch(footer()[0].props.className, /\binvisible\b/)
  assert.equal(mount(progress.type, view.find("FaxPageProgress").props).find("Clock"), null)
})

test("stacked delivery estimates only within the current page and keeps identical log rows still", ({ mock }) => {
  let now = 0
  mock.method(performance, "now", () => now)
  mock.method(Date, "now", () => now)
  const fax = { status: "sending", pagesSent: 0, pagesSubmitted: 2, error: null }
  const view = deliveryPreview(fax, { stacked: true, summaries: undefined, beat: 1 })
  const activity = () => view.find("FaxActivityLog")
  const initialEntries = activity().props.entries
  const progress = mount(view.find("FaxPageProgress").type, view.find("FaxPageProgress").props)
  const percent = () => progress.findWhere(node => node.props?.role === "progressbar").props["aria-valuenow"]
  assert.equal(percent(), 15)

  now = 10_000
  assert.equal(percent(), 15, "time alone does not advance the estimate")
  view.update({ fax: { ...fax }, beat: 2 })
  assert.equal(activity().props.entries, initialEntries)
  const log = mount(activity().type, activity().props)
  assert.equal(log.find("FaxLogMessage"), null)
  const timestamp = log.find("FaxLastUpdateTime")
  assert.equal(mount(timestamp.type, timestamp.props).find("time").props.dateTime, new Date(now).toISOString())
  progress.update(view.find("FaxPageProgress").props)
  assert.equal(percent(), 18)

  now = 90_000
  progress.update({ estimateBeat: 3 })
  assert.equal(percent(), 39, "long waits stop at 60% of the first page's share")
  assert.deepEqual(progress.find("bdi").props.children, [0, " מתוך ", 2])
  progress.update({ fax: { ...fax, pagesSent: 1 }, estimateBeat: 4 })
  assert.equal(percent(), 55, "a confirmed page starts a fresh estimate")
  now += 10_000
  progress.update({ estimateBeat: 5 })
  assert.equal(percent(), 68, "the second page uses the shorter estimate")
  progress.update({ fax: { ...fax, status: "finalizing", pagesSent: 2 }, estimateBeat: 6 })
  assert.equal(percent(), 95)
  progress.update({ fax: { ...fax, status: "delivered", pagesSent: 2 }, estimateBeat: 7 })
  assert.equal(percent(), 100)
})

test("last update ticks through intermediate seconds and settles on the new snapshot", ({ mock }) => {
  mock.timers.enable({ apis: ["setInterval"] })
  const start = new Date(2026, 10, 17, 4, 59, 55).getTime()
  const view = deliveryPreview(null, { stacked: true })
  const activity = view.find("FaxActivityLog")
  const log = mount(activity.type, { ...activity.props, lastUpdatedAt: start })
  const timestamp = log.find("FaxLastUpdateTime")
  const clock = mount(timestamp.type, timestamp.props)
  const shown = () => clock.find("time").props.children
  assert.equal(shown(), "04:59:55")

  const next = start + 10_000
  clock.update({ timestamp: next })
  assert.equal(shown(), "04:59:55")
  assert.equal(clock.find("time").props.dateTime, new Date(next).toISOString())
  for (const expected of ["04:59:56", "04:59:57", "04:59:58", "04:59:59", "05:00:00", "05:00:01", "05:00:02", "05:00:03", "05:00:04", "05:00:05"]) {
    mock.timers.tick(40)
    assert.equal(shown(), expected)
  }
  mock.timers.tick(1_000)
  assert.equal(shown(), "05:00:05")
})

test("first-page delay freezes the amber bar while fresh polls advance the timestamp", ({ mock }) => {
  let now = 0
  mock.method(Date, "now", () => now)
  mock.method(performance, "now", () => now)
  const fax = { status: "sending", pagesSent: 0, pagesSubmitted: 2, error: null }
  const view = deliveryPreview(fax, { stacked: true, summaries: undefined, beat: 1, delayScope: "first-page-delay-test" })
  const progressProps = () => view.find("FaxPageProgress").props
  const progress = mount(view.find("FaxPageProgress").type, progressProps())
  const width = () => progress.findWhere(node => node.props?.role === "progressbar").props.children.props.style.width
  const poll = (time, beat, snapshot = fax) => {
    now = time
    view.update({ fax: { ...snapshot }, beat })
    if (view.find("FaxPageProgress")) progress.update(progressProps())
  }

  poll(74_999, 2)
  assert.equal(progressProps().tone, "active")
  const widthBeforeDelay = width()
  poll(75_000, 3)
  assert.equal(progressProps().tone, "delayed")
  assert.equal(width(), widthBeforeDelay)
  const delayedLog = view.find("FaxActivityLog").props
  assert.match(delayedLog.entries.at(-1).message, /יותר זמן מהרגיל/)

  poll(80_000, 4)
  const laterLog = view.find("FaxActivityLog").props
  assert.equal(laterLog.entries, delayedLog.entries)
  assert.equal(laterLog.lastUpdatedAt, 80_000)
  assert.equal(width(), widthBeforeDelay)

  poll(90_000, 5, { ...fax, pagesSent: 1 })
  assert.equal(progressProps().tone, "active")
  assert.equal(width(), "55%")
  poll(100_000, 6, { ...fax, status: "failed", error: "NO_ANSWER" })
  assert.equal(view.find("FaxPageProgress"), null)
  assert.match(view.find("FaxActivityLog").props.entries.at(-1).message, /אין מענה/)
})

test("activity follows the newest row until the user scrolls up", () => {
  const activity = deliveryPreview(null, { stacked: true }).find("FaxActivityLog")
  const log = mount(activity.type, activity.props)
  const list = { scrollTop: 0, scrollHeight: 150, clientHeight: 100 }
  log.find("ol").props.ref.current = list
  log.update({ entries: [...activity.props.entries, { id: 101, message: "Page sent" }] })
  assert.equal(list.scrollTop, 150)

  list.scrollTop = 20
  log.find("ol").props.onScroll()
  log.update({ entries: [...activity.props.entries, { id: 102, message: "Delivered" }] })
  assert.equal(list.scrollTop, 20)
})

test("entry keeps shared Motion identities while delivery layout is static and responsive", () => {
  const entry = mount(DocumentStep, { document: ready, storedDocument: ready, file: null,
    selection: { status: "empty" }, upload: { status: "idle" }, recipientSummary: "phone", confirmation: "confirm",
    maxFileBytes: 1024, maxPages: 15, onSelectFile() {}, onContinue() {},
  })
  const delivery = deliveryPreview()
  for (const id of ["fax-entry-panels", "fax-document", "fax-recipient"]) {
    assert.equal(entry.findWhere(node => node.props?.layoutId === id).props.layout, true)
    assert.equal(delivery.findWhere(node => node.props?.layoutId === id), null)
  }
  const grid = delivery.findWhere(node => node.props?.["data-entry-layout"] === "delivery")
  assert.equal(grid.type, "div")
  assert.equal(grid.props.layout, undefined)
  assert.match(grid.props.className, /md:grid-cols-\[minmax\(0,1fr\)_minmax\(0,2fr\)\]/)
  const panels = [grid.props.children].flat(Infinity).filter(Boolean)
    .flatMap(node => node.type === "fragment" ? node.props.children : node)
  assert.ok(panels[0].props["data-delivery-document"] !== undefined)
  assert.ok(panels[1].props["data-delivery-recipient"] !== undefined)
  assert.ok(panels[2].props["data-transmission-panel"] !== undefined)
  assert.match(panels[2].props.className, /md:col-start-2/)
  assert.equal(panels[2].props.layout, undefined)
  assert.deepEqual(panels[2].props.initial, { opacity: 0 })
  assert.deepEqual(panels[2].props.animate, { opacity: 1 })
  assert.equal(delivery.find("DocumentDetails"), null, "do not duplicate the attachment in the status panel")
})

test("delivery retains snapshot-driven progress, activity history, payment and confirmation email", () => {
  const view = deliveryPreview()
  const progress = () => view.find("FaxPageProgress")
  assert.equal(progress().props.fax, null, "acknowledgment alone does not invent provider progress")
  view.update({ fax: { status: "sending", pagesSent: 1, pagesSubmitted: 2, error: null }, beat: 1 })
  assert.equal(progress().props.fax.pagesSent, 1)
  assert.ok(view.find("FaxActivityLog").props.entries.length > 0)
  assert.equal(view.findWhere(node => node.props?.className?.includes("fax-heartbeat")), null, "incoming snapshots must not render the disabled full-card sweep")
  const pay = { type: "preview-payment", props: {} }
  view.update({ fax: { status: "delivered", pagesSent: 2, pagesSubmitted: 2, error: null }, paymentAction: pay })
  assert.equal(view.find("CardHeading").props.actions, pay)
  assert.ok(view.find("DeliveryConfirmationPopover"))
  assert.equal(view.findWhere(node => node.props?.className?.includes("fax-heartbeat")), null)
  const entries = view.find("FaxActivityLog").props.entries
  view.update({ fax: { status: "delivered", pagesSent: 2, pagesSubmitted: 2, error: null }, isPaid: true, paymentAction: undefined })
  assert.deepEqual(view.find("FaxActivityLog").props.entries, entries, "identical payment snapshots do not duplicate log entries")
  assert.ok(view.findWhere(node => node.props?.children === "שולם"))
  assert.ok(view.find("CardHeading").props.actions.props.onClick, "paid delivery offers New fax")
})

test("fresh identical snapshots replay only the latest flying message without duplicating history", () => {
  const fax = { status: "sending", pagesSent: 0, pagesSubmitted: 2, error: null }
  const view = deliveryPreview(fax)
  const activity = () => view.find("FaxActivityLog")
  const initial = activity().props.entries
  view.update({ fax: { ...fax }, beat: 1 })
  const repeated = activity().props.entries
  assert.equal(repeated.length, initial.length)
  assert.equal(repeated.at(-1).message, initial.at(-1).message)
  assert.notEqual(repeated.at(-1).id, initial.at(-1).id, "a new row key restarts the entrance")
  const log = mount(activity().type, activity().props)
  assert.equal(log.find("FaxLogMessage").props.message, repeated.at(-1).message)
  assert.equal(log.find("FaxLogMessage").props.dir, "rtl")
  view.update({ fax: { ...fax, pagesSent: 1 }, beat: 2 })
  const advanced = activity().props.entries
  assert.equal(advanced.length, repeated.length + 1)
  assert.equal(advanced[0].id, repeated[0].id, "existing rows keep their keys and do not replay")
  assert.equal(deliveryPreview(fax, { locale: "en-US" }).find("FaxActivityLog").props.dir, "ltr")
})

test("progress aligns only its left edge to the centered log and has square ends", () => {
  const delivery = deliveryPreview({ status: "delivered", pagesSent: 2, pagesSubmitted: 2, error: null })
  const progress = delivery.find("FaxPageProgress")
  assert.equal(progress.props.alignLogLeft, true)
  const rendered = mount(progress.type, progress.props)
  const bar = rendered.findWhere(node => node.props?.role === "progressbar")
  assert.match(bar.props.className, /ml-\[max\(0px,calc\(\(100%-var\(--container-xl\)\)\/2\)\)\]/)
  assert.doesNotMatch(bar.props.className, /rounded|mr-|mx-|max-w-|w-full/)
  const fill = bar.props.children
  assert.doesNotMatch(fill.props.className, /rounded/)
  assert.equal(fill.props.style.width, "100%")
  assert.equal(bar.props["aria-valuenow"], 100)
  const counter = rendered.find("bdi")
  assert.equal(counter.props.className, "font-medium tabular-nums")

  const legacy = deliveryPreview(null, { summaries: undefined })
  const legacyProgress = legacy.find("DocumentDetails").props.pageDetails
  assert.equal(legacyProgress.props.alignLogLeft, false)
  const legacyBar = mount(legacyProgress.type, legacyProgress.props).findWhere(node => node.props?.role === "progressbar")
  assert.match(legacyBar.props.className, /w-full/)
  assert.doesNotMatch(legacyBar.props.className, /ml-|rounded/)
})

test("failed delivery retains retry/edit actions and hides zero-page progress, not partial progress", () => {
  const props = { fax: { status: "failed", pagesSent: 0, pagesSubmitted: 2, error: "BUSY" } }
  const view = deliveryPreview(props.fax)
  assert.equal(view.find("FaxPageProgress"), null)
  const failure = view.find("CardHeading").props.actions
  assert.equal(failure.type.name, "FaxFailureActions")
  assert.equal(typeof failure.props.onRetry, "function")
  assert.equal(typeof failure.props.onEditNumber, "function")
  assert.equal(typeof failure.props.onEditDocument, "function")
  view.update({ fax: { ...props.fax, pagesSent: 1 } })
  assert.equal(view.find("FaxPageProgress").props.fax.pagesSent, 1)
})

test("failed split-layout faxes offer retry with read-only summaries", () => {
  const fax = { status: "failed", pagesSent: 0, pagesSubmitted: 2, error: "NO_ANSWER" }
  for (const isPaid of [false, true]) {
    const view = mount(HydratedFaxFlow, {
      splitLayout: true,
      session: { document: ready, fax, recipient: savedRecipient, quote, payment: { isPaid } },
      price: quote, locale: "he-IL", maxFileBytes: 1024, maxPages: 15, beat: 0,
    })
    assert.equal(view.find("RecipientSummary").props.onEdit, undefined)
    assert.equal(view.find("DocumentSummary").props.readOnly, true)
    const delivery = view.find("FaxDeliveryStatusStep")
    const failure = mount(delivery.type, delivery.props).find("FaxFailureActions")
    const actions = mount(failure.type, failure.props).flush().props.children[0].props.children
    assert.deepEqual(actions.map(action => action.props.children.at(-1)), ["שליחה מחדש"])
  }
})
