# Fax Direct

Fax Direct is a focused Hebrew service for sending a one-time fax without
creating an account or buying a subscription. The first market is Israel: one
PDF, one Israeli recipient, up to 10 pages, for a flat one-time price configured
per market.

The landing page and application are the same page. The customer selects a
document, enters the fax number, pays once, and follows delivery through the
same three-card interface.

See [MILESTONES.md](./MILESTONES.md) for completed work and the remaining
product roadmap. See [API.md](./API.md) for the detailed InterFAX data contract
and status-mapping rules.

## Current flow

1. The browser creates or restores a signed, human-readable session cookie.
2. The browser inspects the PDF for immediate feedback.
3. The document endpoint repeats validation and page counting authoritatively,
   stores the PDF in private R2, and saves its metadata in the session.
4. The recipient endpoint validates and normalizes the Israeli fax number,
   then stores the server-owned quote.
5. Clicking "תשלום ושליחה" starts one payment Workflow identified by the
   session ID; viewing the summary alone never creates a sale.
6. The Workflow loads the server-owned quote and market settings, creates the
   Bit PayMe sale, validates its response, adds generic buyer prefill,
   and persists the hosted checkout in D1.
7. The Workflow publishes the checkout and payment state through the session
   Durable Object. Once its URL arrives, Bit checkout appears inside the card.
   Reloads restore the summary and saved checkout without creating another sale.
8. A successful PayMe form webhook sends an event to the waiting payment
   Workflow. It marks D1 and the session paid, broadcasts the transition to
   the browser, and starts fax delivery.
9. The Workflow loads the PDF from R2, submits it to InterFAX, records the
   transaction in D1, and starts the global polling loop.
10. Every 10 seconds, the polling coordinator batches active InterFAX
   transactions, updates D1, and projects user-facing progress into the
   matching session Durable Object.
11. The Durable Object broadcasts its authoritative session snapshot over the
   browser's PartySocket connection.

InterFAX submission itself is attempted once. If it fails, the Workflow marks
the session fax as failed and stops; it does not automatically risk sending a
second real fax. A final failure unlocks editing and offers a manual retry
inside the same paid session.

### PayMe payment flow

The PayMe integration currently follows this flow:

1. The customer presses "תשלום ושליחה". A saved pending checkout is reused;
   otherwise the browser sends `POST /api/session/payment`.
2. The endpoint restores the signed browser session and calls
   `startFaxPayment()` with its session ID.
3. `startFaxPayment()` reads the session's D1 payment state. `pending` or
   `paid` makes the request a safe no-op, `failed` restarts the deterministic
   Payment Workflow, and no row creates or resumes that session's instance.
4. The Workflow loads the session's server-owned quote and localized market
   configuration.
5. A durable step gives `PayMeService.generateSale()` one 30-second attempt,
   requesting `sale_payment_method=bit`. Failure is published to the session
   immediately; a later Pay request may restart the errored Workflow.
6. D1 inserts the sale when no payment exists, replaces a `failed` payment, or
   retains the existing row when it is already `pending` or `paid`. The
   retained row is the application's authoritative payment.
7. The Workflow publishes the checkout URL and `pending` state through the
   session Durable Object and its existing WebSocket, then waits for a
   `payment-completed` event.
8. The payment button creates checkout on demand, then the card embeds its URL.
   Its URL prefills name "לקוח מזדמן", phone "0500000000", and email
   "guest@fax.direct"; these are generic values, not collected customer data.
   The summary and QR frame align side by side on wide cards and stack on small
   screens. Stacked checkout stays square up to 320px, shrinking to fit smaller
   cards; PayMe supplies its Bit application link on mobile.
   Returning or reloading restores the saved checkout without another sale.
   Other payment methods remain an availability notice, not a second checkout.
9. Only a webhook with `notify_type=sale-complete` and `payme_status=success`
   sends that event to the existing Workflow using `transaction_id` as the
   session ID. An early event is buffered until the Workflow reaches its wait.
   Unsuccessful notifications are acknowledged without changing payment state.
10. The event resumes the Workflow, which updates D1 and the session Durable
    Object to paid, publishes delivery status through WebSocket, and schedules
    the fax-delivery Workflow. The React return page redirects standalone
    tabs home to restore the session. Inside an iframe it shows a waiting
    message until the parent receives the session update, without loading the
    full homepage inside the frame. It uses the shared spinner and styling.
11. PayMe's hosted checkout owns payment-attempt recovery. Unsuccessful
    notifications do not replace the sale. The separate retry path for
    checkout-creation errors remains available when no URL was obtained.

Payment confirmation trusts the successful webhook without signature
authentication or a PayMe API readback. Browser returns and session reloads
only restore the UI; they do not confirm payment or wake the Workflow.

The D1 payment row stores a unique `receipt_number` when payment is confirmed.
The same atomic update marks the sale paid and assigns the next number;
repeated confirmations keep the existing number.

### Google Ads attribution and payment reporting

The browser reads `gclid` from the landing URL and sends it as optional
`{ gclid }` JSON in `POST /api/session`. The ID is stored in the session's
private nullable `gclid` text column. A different click replaces the ID while
unpaid. Missing click IDs never clear it, and paid sessions reject changes.
Invalid JSON is handled by the session route's existing error response.

Backend callers retrieve the ID through `FaxSession.getGclid()`. It is
not included in HTTP session responses or WebSocket snapshots. Starting a new
fax does not copy attribution.
The column is created for fresh sessions only; existing session databases are
not migrated. No D1 migration is required.

After the success webhook confirms payment and the payment Workflow starts fax
delivery, a final durable step reports the conversion through Google's Data
Manager API, using `google-auth-library` for service-account authentication.
Sessions without `gclid` skip reporting. The request includes the
checkpointed payment-event timestamp, the actual sale amount in ILS (not
agorot), and the PayMe sale ID as `transactionId` for Google-side deduplication.
No extra reporting table or migration is needed.

Reporting uses the Workflow defaults: five retries with exponential backoff
starting at ten seconds, and a ten-minute timeout per attempt.
Exhausted retries are logged without changing payment or delivery status.
`google_ads_conversion_accepted` records Google's request ID and field warnings;
acceptance means ingestion, not confirmed attribution. The reporting step also
retains that response for later diagnostics.

`GOOGLE_ADS_CUSTOMER_ID` and `GOOGLE_ADS_CONVERSION_ACTION_ID` are non-secret
Wrangler variables. `GOOGLE_ADS_SERVICE_ACCOUNT_JSON` must be a Worker secret
containing the complete service-account JSON; the downloaded file is not
imported or bundled. Upload it separately before using reporting. Each configured
environment reports to the specified Google Ads account, including dev if given
credentials and a real click ID; PayMe sandbox mode is not a Google Ads sandbox.

## Architecture

| Component | Responsibility |
| --- | --- |
| Next.js | Server-rendered page, interactive React client, and HTTP route handlers |
| OpenNext for Cloudflare | Packages Next.js as the deployed Worker |
| Custom Worker entry point | Routes WebSocket upgrades and exports Durable Objects and Workflows |
| Workers KV | Editable Israel market limits and pricing without redeployment |
| R2 | Private, temporary PDF storage with a 24-hour lifecycle rule |
| `FaxSession` Durable Object | Per-session SQLite state and live WebSocket snapshots |
| `PaymentWorkflow` | Durable sale creation, persistence, webhook wait, paid-state publication, and delivery kickoff |
| `FaxDeliveryWorkflow` | Durable paid-fax orchestration through InterFAX submission |
| D1 | Authoritative PayMe sale records and globally queryable InterFAX transactions |
| `FaxPollingCoordinator` Durable Object | Owns the single ten-second polling alarm |
| PayMe | Hosted payment checkout and asynchronous payment confirmation |
| InterFAX | Fax submission and delivery status provider |

The storage responsibilities are deliberately separate:

- The session Durable Object contains browser-facing facts and private Google
  Ads attribution. Only the explicit public snapshot is sent to the browser.
- D1 contains payment-provider records plus InterFAX transaction IDs and
  numeric fax state so global workflows and coordinators can query them.
- R2 contains the PDF bytes; neither Workflow parameters nor Durable Object
  SQLite contain the document itself.
- The Workflow executes the durable sequence but does not become the browser's
  source of truth.

## Project layout

| Path | Purpose |
| --- | --- |
| `src/app` | Next.js pages and API routes |
| `src/components/fax-flow` | Three-card browser flow and client hooks |
| `src/server/session` | Signed browser sessions and `FaxSession` Durable Object |
| `src/server/pdf` | Authoritative PDF inspection |
| `src/server/recipient` | Backend recipient validation |
| `src/server/quote` | Server-owned price calculation |
| `src/server/payment` | PayMe boundary, Payment Workflow, and D1 payment persistence |
| `src/server/fax` | InterFAX client, Workflow, D1 repository, polling, and mappings |
| `src/shared` | Types and validation shared safely with browser code |
| `config` | Validated market configuration source |
| `drizzle/d1` | Global D1 migrations |
| `scripts` | Market publishing and direct InterFAX diagnostic scripts |
| `worker.ts` | Public Cloudflare Worker entry point |

Server-only code lives under `src/server`. Code under `src/shared` must remain
safe to bundle into the browser.

## Owner dashboard

`/dashboard` reads the latest 100 sessions with a transmission or checkout in
D1. It loads all attempts and sales for those sessions, then reads current
recipient/document metadata from their Durable Objects. Confirmed payment
amounts are counted once per sale, independently of delivery retries.

The page is rendered for each request and is not cached. Cloudflare Access
protects `/dashboard` and its subpaths on the production, dev, and Worker
hostnames. PDF bytes are streamed through `/dashboard/documents/[sessionId]`;
no public R2 URL is issued. The existing PDF library loads when a document is
opened. Refresh reloads records from the server.

Upload-only sessions have no global D1 index and are not listed. Recipient and
document details reflect the current session, rather than a historical copy
per attempt. The activity panel uses recorded D1 timestamps; it does not
reconstruct the full browser progress log. The originating website is not
persisted. Missing metadata/files are shown as unavailable, without removing
the recorded transmission and payment history.

## Development

| Command | Purpose |
| --- | --- |
| `npm install` | Install dependencies |
| `npm run dev` | Run the normal Next.js development server |
| `npm run logs:workflow` | Describe the latest delivery Workflow instance |
| `npm run build` | Build the Next.js application |
| `npm run preview` | Build and preview through OpenNext/Cloudflare |
| `npm run deploy` | Build and deploy the production Worker |
| `npm run deploy:dev` | Build and deploy the isolated dev Worker |
| `npm run cf-typegen` | Regenerate TypeScript types for Cloudflare bindings |
| `npm run config:seed` | Validate and seed local `market:IL` KV data |
| `npm run config:publish` | Validate and publish production `market:IL` KV data |
| `npm run config:publish:dev` | Validate and publish dev `market:IL` KV data |
| `npm run db:d1:generate` | Generate a D1 migration from the Drizzle schema |
| `npm run db:d1:migrate:local` | Apply D1 migrations locally |
| `npm run db:d1:migrate:remote` | Apply production D1 migrations in Cloudflare |
| `npm run db:d1:migrate:dev` | Apply dev D1 migrations in Cloudflare |
| `npm run interfax:test` | Send a diagnostic fax using `.dev.vars` credentials |

`npm run dev` is useful for interface work, but the current internal Durable
Object and Workflow bindings require a deployed Worker for a complete
end-to-end test. The OpenNext build still verifies that the Worker bundle can
be produced locally.

Interface states that normally require a paid and failed fax are reachable
without one. `/dev/cards` renders the three-card stack at each position and
`/dev/delivery` renders every delivery state, both from fabricated props
against the production components, so a correction made while looking at a
preview is a correction to the application itself.

The delivered `/dev/delivery` examples exercise the confirmation-email popover
with a simulated two-second send and success or failure. They reuse the
production card and email form, with a local sender that makes no API requests.

Deploying does not run migrations. `npm run deploy` ships code and bindings
only, so a schema change needs `npm run db:d1:migrate:remote` as a separate
step; shipping code that writes a column the database lacks fails at the
Workflow step that stores the transmission.

### Prepared PDF preview

The inline preview renders a freshly uploaded PDF from the local file.
Converted uploads and restored sessions use `GET /api/session/document/preview`,
which checks the browser session and streams the prepared PDF from R2 through the
Worker. The browser fetch stays on the app's origin.

The summary's Preview button opens our modal with the browser's native PDF
viewer through `<embed type="application/pdf">`, without an external viewer
service. A visible separate-tab link provides a fallback for browsers that do
not embed PDFs well; controls and mobile support depend on the browser.
Only opening it requests `POST /api/session/document/preview`; mounting the
payment card makes no preview request. The endpoint uses the existing signed
browser cookie, checks the current document is a ready PDF and still exists in
R2, then returns a signed read URL valid for one hour from issuance. It reuses
the conversion URL signer, which creates both GET and PUT URLs, but returns no
write URL or R2 credentials to the client. Responses use `Cache-Control:
no-store`. Closing aborts an unfinished request; reopening requests a fresh URL.

The prepared PDF is the object used for fax delivery, including conversion
output for images, DOCX and XLSX. Excel uploads use CloudConvert's default print
layout, without image-style A4 fitting; legacy XLS files are not accepted. The
converted PDF is subject to the existing page limit. A signed URL grants anyone
holding it temporary read access to that object; it is not tied to the browser
cookie after issuance.
The URL does not extend R2 retention: deletion makes the PDF unavailable before
the URL expires. Replacing the document under the same R2 key also changes what
that URL reads.

The native viewer loads the PDF directly from R2. Preview does not write changes back
to the stored fax document, even if a native viewer offers local editing or
download controls. The separate SimplePDF editing link in the upload card is
unchanged.

`/dev/cards` opens a public sample PDF to review the modal without a session;
the sample does not represent the fabricated document metadata shown in the
summary.

### Delivery confirmation email

After successful delivery, "קבלת אישור מסירה" opens a popover with an email
input and "שלחו לי אישור מסירה" submit button. Submitting requests
`POST /api/session/delivery-confirmation` with the signed session cookie and
`{ email }`. The endpoint validates the address, selects the session's latest
successfully delivered InterFAX transaction, starts a new confirmation Workflow,
and waits for completion. The form shows sending, success, and retryable errors.

The Workflow reads delivery details from InterFAX, renders the Hebrew HTML
template as the email body, and fetches InterFAX's rendered fax PDF to attach.
It sends through the `EMAIL` binding from `confirmations@fax.direct`, with
Reply-To `support@fax.direct`. The endpoint returns Cloudflare's message ID,
confirming acceptance for sending; delivery can be checked in Email Sending
activity. Each explicit request creates a new Workflow and can send another copy.

The email flow creates no additional R2 copy. The provider must still retain the
fax image; if it is unavailable, the request fails before sending. Provider
retention settings are unchanged. HTML-to-A4-PDF rendering remains available as
`renderDeliveryConfirmationPdf()` in the confirmation service for future use.

`predev` and `prebuild` generate an ignored TypeScript module containing the logo
as a data URL. Replace `public/fax-direct-logo.png` and restart development or
rebuild to update the embedded logo; no dev/production base URL is required.
The generator can also be run explicitly with `npm run generate:confirmation-logo`.

### Reading production logs

`wrangler tail` streams what is happening now and keeps nothing, so it is only
useful when you can arrange to be watching before the thing you want to see.
Past requests come from the Workers Observability query API instead:

```
POST https://api.cloudflare.com/client/v4/accounts/$ACCOUNT_ID/workers/observability/telemetry/query
{
  "queryId": "<any label>",
  "timeframe": { "from": <epoch ms>, "to": <epoch ms> },
  "parameters": { "datasets": ["cloudflare-workers"] },
  "view": "events",
  "limit": 1000
}
```

Two things make this fail silently rather than loudly. `view: "events"` is
required — without it the call still returns `success: true` and simply hands
back nothing, which reads exactly like a quiet period. And the token wrangler
holds will not work: its OAuth scopes cover `workers_tail (read)`, which is the
live stream only, so the query API answers `10000 Authentication error`.

The query therefore needs its own API token, created in the Cloudflare
dashboard with Workers Observability read. Keep it in `.cf-observability-token`
at the repository root, which `.gitignore` excludes:

```
TOKEN=$(tr -d '\n' < .cf-observability-token)
ACCOUNT_ID=094b9620db11564b5864c0afaebae778
```

The file is deliberately not committed, so a fresh clone has to be given one
before any of this works. If the token is missing or rejected, that is the
first thing to check rather than the query.

Each returned event carries `source.message` and `$workers`. Request lines
appear as `GET|POST <url>`; everything else is application logging, which is
why the structured log names are single searchable tokens (`beginDelivery`,
`fax_socket_closed`, `interfax_transaction_completed`) rather than sentences.
The HTTP status lives at `$workers.event.response.status`, and it is worth
looking at even for requests that report `outcome: "ok"` — a Worker that
returns 401 has run successfully from Cloudflare's point of view.

## Configuration

Operational market settings live in `config/market.il.json`. Publishing writes
the validated object to the `market:IL` KV key, allowing the page limit, upload
limit, and price to change without redeploying the application.

Local secrets are read from the ignored `.dev.vars` file. Production secrets
are stored through Wrangler. Current secret bindings include:

- `SESSION_COOKIE_PASSWORD`
- `INTERFAX_USERNAME`
- `INTERFAX_PASSWORD`
- `PAYME_SELLER_ID`
- `GOOGLE_ADS_SERVICE_ACCOUNT_JSON`

Cloudflare resource bindings are declared in `wrangler.jsonc`: KV, private R2,
D1, both Durable Object classes, the payment Workflow, and the delivery
Workflow. PayMe's base URL and callback URL are environment variables there.

### InterFAX transport

Production requests use `https://interfax.fax.direct`, which must remain routed
through the Cloudflare Tunnel to Caddy on `http://127.0.0.1:8080`. Caddy removes
`X-Forwarded-For` and proxies the request to `https://rest.interfax.net` with the
provider host and TLS SNI preserved. This proxy is required because InterFAX
returns 401 before evaluating Basic auth when `X-Forwarded-For` contains an IPv6
address, as it does for direct requests from Cloudflare Workers.

Caddy resolves the provider per request rather than at startup, so a momentary
DNS failure cannot leave the proxy down until someone restarts it. Its site
address matches any host, because cloudflared forwards the tunnel route's own
host header rather than the listener's address, and `default_bind` keeps the
socket on loopback so only the tunnel can reach it.

The `npm run interfax:test` diagnostic intentionally calls InterFAX directly
from the developer machine, so it can distinguish provider or authentication
problems from the Cloudflare transport path.

## Reliability and privacy

- Signed cookies prevent clients from inventing valid session identities.
- Backend validation is authoritative even when the browser already validated.
- PDFs stay private in R2 and expire after 24 hours.
- InterFAX fax-image retention follows provider account settings, independently
  of our R2 lifecycle.
- Workflow steps checkpoint their results, so later failures resume after the
  last completed step.
- The external fax-submission step has automatic retries disabled because it is
  not idempotent.
- D1 insertion is replay-safe if Cloudflare repeats the persistence step.
- Payment creation uses one deterministic Workflow instance per session.
- The session's atomic delivery gate and attempt-specific Workflow ID keep
  repeated successful callbacks from starting duplicate fax deliveries.
- WebSocket loss does not stop paid backend work; reconnecting restores the
  latest Durable Object snapshot.

PayMe callbacks parse the form's notification type, success status, and session
routing field. They are not authenticated, and the reported payment is not
verified against PayMe's API. Only an existing payment Workflow is signaled;
already-paid sessions acknowledge duplicate notifications without another event.

The first release intentionally treats an InterFAX submission error as failed.
Searching InterFAX by the session reference to reconcile an ambiguous timeout
is a later reliability refinement.
