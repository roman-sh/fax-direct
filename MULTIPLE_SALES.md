# Multiple payment methods — deferred implementation

Recorded on 2026-10-25. This is a handoff and design record, not a description
of completed functionality. Keep agreed decisions separate from proposals and
open questions when resuming this work.

## Status and immediate priority

We are deferring our own Bit / Google Pay / Apple Pay selection while we test a
more important product change: send the fax before payment, then show one
PayMe-hosted `multi` checkout only after confirmed successful delivery.

The custom buttons may improve checkout presentation, but the immediate concern
is the low number of payments. We want to test the send-first flow without also
implementing wallet SDK integration and multiple-sale coordination.

At the user's request, the uncommitted multiple-sale backend changes were
discarded, and commit `45fdc37` (`Key payment records by PayMe sale ID`) was undone
by revert commit `8d11d81`. That schema migration was generated but was not
applied to local, development, or production D1 during this work. No custom
wallet UI or SDK integration was implemented.

After that rollback, the application is back to its existing Bit-only,
payment-before-delivery flow. Neither `multi` nor sending before payment is
implemented by this document.

## Original handoff

The following is the handoff supplied by the user at the start of this work.

> We want to replace FaxDirect’s Bit-only checkout with our own payment-method selection inside the existing payment card. We considered PayMe’s hosted `multi` checkout, but it includes its own Bit option and credit-card form, with limited customization. Our own layout gives us control over which methods appear and how customers move between them.
>
> The checkout area will have two views. The first shows the available payment buttons, primarily Bit, Google Pay, and Apple Pay. Selecting Bit replaces those buttons with the existing hosted Bit checkout: a QR code on desktop or the appropriate Bit flow on mobile. An “Other payment methods” link switches back to selection. The payment summary remains visible; only the checkout area changes.
>
> Google Pay and Apple Pay use PayMe’s direct SDK integrations. Their buttons launch the wallet-controlled interface while our selection view remains underneath. Google Pay may open a browser popup, while Apple Pay may display a native payment sheet. We don’t wrap those interfaces in our own modal or control their dimensions. Cancelling leaves the customer on our selection view. Wallet buttons should appear only when the merchant configuration and the customer’s environment support them. Their sales and SDK integrations must be prepared before the buttons can start payment.
>
> Each method needs its own PayMe sale. Every sale has a sale ID and a hosted checkout URL, including Google Pay and Apple Pay sales. We will retain the exact URL returned by PayMe. The distinction is how our frontend chooses to launch payment: Bit—and credit card if we offer it—uses the hosted URL in an iframe; Google Pay and Apple Pay use the sale ID with their respective SDKs. We’ll branch directly by payment method, without introducing an `integration` field or configuration map.
>
> The Durable Object will track the current sale for each method and the overall session payment status:

```ts
payment: {
  status: "pending",
  sales: {
    bit: {
      saleId: "SALE...",
      checkoutUrl: "https://..."
    },
    "google-pay": {
      saleId: "SALE...",
      checkoutUrl: "https://..."
    },
    "apple-pay": {
      saleId: "SALE...",
      checkoutUrl: "https://..."
    }
  }
}
```

> When a new sale is created, publishing it simply overwrites that method’s entry and preserves the other entries. There is no “only if empty” check. Switching checkout views reuses this current sale data. Updating the map doesn’t cancel an older sale or reset an already-paid session.
>
> D1 serves a different purpose: it stores individual sale records, including previous sales that have been replaced in the Durable Object map. `payme_sale_id` becomes the primary key, with a non-unique index on `session_id`. We keep the existing sale details, including `payment_method` and `checkout_url`. A successful webhook marks the specific **D1 sale** paid using its sale ID. Separately, the **Durable Object session payment status** becomes paid, allowing fax delivery. Older sale records remain useful because their payment callbacks could still arrive.
>
> Payment Workflows will use deterministic IDs such as `${sessionId}-${paymentMethod}`, following the existing `createBatch` pattern. This prevents repeated requests from creating separate Workflow instances for the same session and method. Callbacks must identify the sale and reach the corresponding Workflow. Since several method Workflows can exist, successful payments must coordinate through the session so delivery and conversion reporting happen once.
>
> We want to implement this in small changes, reviewing between commits. Intermediate changes may temporarily break functionality because we can use the dev environment. Storing full webhook payloads and adding downloadable payment receipts were discussed and explicitly deferred.

The handoff's payment-before-delivery wording reflects the original plan. If we
resume custom wallet buttons after implementing send-first, adapt delivery
coordination accordingly: a payment callback must not send an already-delivered
fax again.

## Decisions and realizations from the discussion

### Region configuration and browser availability are different

- Configure offered methods in the region's KV configuration. The intended
  initial list for Israel is Bit, Apple Pay, and Google Pay. Credit card is
  undecided for our custom selection.
- The server-rendered homepage already loads Israel's KV configuration and
  passes configuration values to `FaxSheet`. Pass the offered-method list there;
  a separate configuration API is not necessary for the current architecture.
- The frontend checks wallet availability using the SDK in the customer's
  browser. A server-side payment Workflow cannot perform that browser check.
- Prepare only methods offered by the region and usable in that environment.
  Reuse existing current sales where appropriate.
- Do not persist browser-specific `unsupported` results as session-wide facts
  in the DO. The same session could be opened on another device.
- Availability does not replace merchant activation, domain setup, credentials,
  or successful SDK initialization.

### What renders each button

- Bit is our own button. It switches our checkout area to the existing hosted
  Bit iframe. An “Other payment methods” link returns to selection.
- Apple Pay uses Apple's official `apple-pay-button` element and button library.
  PayMe's SDK connects that element to the prepared Apple Pay sale.
- Google Pay uses a container in our card. PayMe's SDK integration mounts the
  wallet button using its sale ID and supported appearance options.
- Do not draw custom lookalikes for the official wallet buttons. We control
  placement, visibility, and documented appearance options.
- Clicking a wallet button invokes the wallet-controlled payment interface.
  Keep the method-selection area underneath; cancellation leaves it available.

### Agreed presentation: one spinner, then the selection together

The final UI direction discussed was not separate visible placeholders and not
buttons appearing one by one:

1. Clicking the existing payment action replaces it with one loading indicator
   in the checkout area. The payment summary stays visible.
2. Load the SDKs and determine which configured methods this browser can use.
3. Request preparation of the eligible sales, with one payment Workflow per
   method. These can prepare independently and in parallel.
4. Keep the method-selection container mounted but hidden while its SDK buttons
   are initialized. Mounting must allow the SDKs to find their target elements.
5. Reveal the prepared selection together when every expected method has
   finished preparation, successfully or unsuccessfully. Hide failed methods;
   the user explicitly rejected per-method retry buttons.
6. Reveal the same initialized elements rather than destroying and recreating
   the SDK buttons when switching visibility.

Verify the SDKs' behavior and sizing in a hidden container during implementation;
this UI plan has not been tested with live wallet integration.

The original payment action does not need to be re-enabled after it has been
replaced with the method selector. The remaining readiness state describes the
methods, not that original button.

### What ends loading

- The frontend knows the expected methods from region configuration filtered by
  browser availability.
- Session/WebSocket updates notify it when a payment Workflow publishes sale
  data or a preparation failure.
- Frontend SDK initialization also finishes asynchronously. For a wallet, a sale
  ID alone is not sufficient; its button must be initialized and ready for a
  user click.
- Recompute readiness when either source changes. These checks do not create
  more payment Workflows or require polling payment Workflow execution.
- “Prepared” is not “payment Workflow finished.” Each payment Workflow continues
  waiting for payment after publishing its sale. Waiting for all payment
  Workflows to complete would incorrectly wait for payment itself.
- A missing sale entry is not a failure result. It could still be preparing, so
  explicitly report terminal preparation failures to avoid an endless spinner.

### Existing status fields and the unresolved replacement

The DO already had `paymentStatus` and one `checkoutUrl` before this work. Its
`getSession()` method exposes them as `payment.status` and `payment.checkoutUrl`.
The existing payment Workflow writes `initiated` before creating a PayMe sale,
`failed` if sale creation fails, and `pending` when publishing the checkout URL.
After successful payment it sets the session to `paid`.

The existing frontend uses both an immediate local `starting` state and the DO's
`initiated` state to disable the payment action and show loading. The persisted
DO status preserves that behavior after a page refresh. Backend payment
Workflow identity separately protects against creating another instance on a
repeated request.

The D1 sale row is created only after PayMe returns a sale. The existing payment
Workflow inserts it as `pending` and later marks it `paid`; it does not record
pre-sale creation progress there.

With multiple methods, a single global `pending` check must not prevent another
method's payment Workflow from preparing its sale. Also, one method's failure
must not overwrite the entire session's successful or paid state.

We discussed keeping only `pending` / `paid` globally and representing each
method's preparation separately. **The exact per-method status shape was not
finalized.** Do not treat removing `initiated`, or adding per-method fields, as
already approved. Preserve enough information for refresh recovery, creation
failure reporting, and the all-methods readiness check.

Likewise, changing `startFaxPayment()` from reading a D1 sale to reading the DO
was disputed and is being rolled back. Agree explicitly on the new endpoint's
decisions and sources before implementing them. Separate these questions:

- Has the session received a successful payment?
- Does the requested method already have a current sale?
- Does that method's payment Workflow need creating or restarting?

Fetching a few D1 sales is not inherently a performance concern. The issue is
their meaning: old sale rows may remain, a session lookup returning one row is
ambiguous, and no sale row cannot distinguish an unstarted payment Workflow
from one still creating a sale or one that failed before creation.

### D1 and callback lessons to retain when resuming

- Multiple-sale D1 inserts must append by sale ID, not overwrite a session row.
- Replaying insertion of the same sale must not reset a paid row.
- Parse `payme_sale_id` from successful callbacks, resolve the stored session and
  method, and route to the corresponding payment Workflow.
- Mark only the callback's sale paid. If an older sale is paid, conversion
  reporting must use that sale's ID, amount, and currency, not a newer sale.
- D1 and DO payment updates are separate writes. Handle retries and recovery;
  do not imply the two stores change atomically.
- Coordinate successful method payment Workflows so session-level effects and
  conversion reporting happen once. A deterministic payment Workflow ID per
  method does not by itself solve this cross-method problem or prevent every
  possible double charge.
- An early callback might arrive before the sale is saved. The discarded draft
  returned 503 for an unknown sale to permit provider retry. Reconsider this
  explicitly when implementing callback routing rather than silently changing
  existing early-event handling.
- The browser session expires after 24 hours. That does not delete D1 rows, and
  provider callbacks are not authenticated by the browser cookie. Do not assume
  expired browser sessions make all old sale records irrelevant.
- Changing the primary key requires a schema migration, even though row values
  do not change. The reverted migration copied existing rows unchanged while
  rebuilding the table; it was not a transformation of sale data.

## New priority: successful fax first, then hosted multi checkout

This is the direction to design and implement next, not completed behavior:

1. The customer requests fax delivery before paying.
2. The fax-delivery Workflow sends the fax and obtains confirmed successful
   delivery. Failure does not lead to a request for payment.
3. After confirmed success, create one PayMe sale with `sale_payment_method:
   "multi"` and display its hosted checkout in our existing card.
4. The payment Workflow handles that sale's payment confirmation independently
   of fax delivery. It must not initiate another fax after payment.
5. Keep delivery and payment outcomes separate: delivered and paid, delivered
   but unpaid, or delivery failed. A checkout timeout does not mean fax failure.

The existing code rejects unpaid delivery and starts the fax-delivery Workflow
from the payment Workflow after payment. Reversing this dependency is a real
application-flow change, not just changing `bit` to `multi` in the API request.

Hosted `multi` keeps one sale/checkout rather than our custom set of per-method
sales. It trades layout control for a simpler first experiment. Previously
observed concerns were its credit-card form and mandatory Bit fields; some
buyer fields are already prefilled. Recheck actual merchant/environment behavior
when implementing it. The user is not yet committing to keeping this hosted UI
permanently.

### Agreed direction for limiting unpaid sending

The user proposed an IP-based reservation table: an IP with a pending unpaid
send cannot send again for 24 hours; confirmed payment releases it earlier.
This is not implemented.

The minimal proposed row contains:

```ts
ip
sessionId
blockedUntil
```

Proposed lifecycle:

- Before starting the fax-delivery Workflow, atomically reserve the IP. An
  unexpired reservation blocks another send, including from a new session.
- Keep the reservation after successful delivery while payment is outstanding.
- Confirmed payment deletes only the reservation associated with that paid
  session. Payment history remains in the payment records; this table need not
  retain a `paid` row.
- The discussed proposal releases the reservation on failed fax delivery.
  Confirm exact failure/retry handling during implementation.
- After 24 hours the reservation no longer blocks sending, even if unpaid.
- A late payment for an older fax must not delete a newer reservation for the
  same IP. Resolve the reservation through the stored session, not the IP used
  by the customer when they eventually pay.

Read the visitor IP from Cloudflare's `CF-Connecting-IP` header at the trusted
request boundary. IP is a connection signal, not a unique person: shared
office/mobile connections can block unrelated users, while changing networks or
using a VPN can bypass the restriction. Session cookies add context but can be
cleared. Do not describe this mechanism as guaranteed user identification.

Cloudflare's simple Workers rate-limit binding supports 10- or 60-second windows
and approximate per-location enforcement, not this strict 24-hour reservation.
D1 or a Durable Object can implement the application reservation. Choose the
storage and atomic operation explicitly; no implementation choice was finalized.
Turnstile Ephemeral IDs were considered unnecessary for this initial experiment;
they require Enterprise and are not guaranteed unique identities.

## Open questions before implementation resumes

- Define each endpoint and the precise fax-delivery/payment Workflow handoff for
  send-first. Do not retain the old payment-triggered delivery accidentally.
- Finalize how the unpaid reservation is claimed, released, and tied to retries,
  and how the blocked customer sees the existing payment request.
- Decide how to recover a delivered fax whose sale creation failed and how long
  its payment request remains usable.
- Define how to present a failure of all payment options. Failed methods remain
  hidden and there are no per-method retry buttons, but an empty card must not
  leave the customer without an explanation or an endless spinner.
- For a later custom selector, finalize method preparation state, refresh
  recovery, and SDK initialization/cleanup. Do not assume the illustrative
  `sales` shape already represents preparation failures.
- Confirm merchant activation, public SDK credentials, approved domains, and
  supported testing environments with PayMe before depending on wallet buttons.
- Review in small, explicitly approved changes. Get separate approval for
  commits, deployment, and applying database migrations.

## References

- [Existing PayMe integration notes](PAYME.md)
- [PayMe Apple Pay integration](https://docs-staging.payme.io/marketplaces-and-platforms/payments/apple-pay)
- [PayMe Google Pay integration](https://docs-staging.payme.io/marketplaces-and-platforms/payments/google-pay)
- [Google Pay button and payment APIs](https://developers.google.com/pay/api/web/reference/client)
- [Cloudflare client-IP header](https://developers.cloudflare.com/fundamentals/reference/http-headers/)
- [Cloudflare Workers rate-limit binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)
- [Turnstile Ephemeral IDs](https://developers.cloudflare.com/turnstile/additional-configuration/ephemeral-id/)
