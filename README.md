# Amon

**Know your real profit.** Amon is a small, local-first profit dashboard for
marketplace sellers. It turns sale price, product cost, commission, shipping,
ads and returns into the number that actually matters: net profit per unit and
per month.

The app is a static, installable PWA built with plain HTML, CSS and modern
JavaScript. There is no framework, build step, CDN, analytics or npm
dependency. Local mode is fully offline and stores everything in the browser.
An optional Live mode adds a Cloudflare Worker, D1 and a read-only Trendyol
connection; it stays disabled until you configure it.

- Turkish (default) and English UI
- TRY, USD and EUR formatting
- Dark (default) and light themes
- Desktop, tablet and 360 px-and-up mobile layouts
- Offline support after the first visit on HTTPS or localhost
- Guided help on every input, three one-tap calculators and a searchable glossary
- First-use wizard, plain-language live profit results and gentle warnings
- Original eye logomark, live charts and designed loading/empty/error/offline states
- Optional Live mode: Telegram-code login, read-only Trendyol order sync, real
  profit from order lines, cost gaps, loss hunter, stock cover and bot alerts
- No dependencies: `npm install` is not required

---

## Quick start

```bash
cd ~/amon-app
npm run serve
```

Open <http://localhost:4173>. The server has no dependencies and serves only
`public/`.

Useful commands:

```bash
npm test         # pure logic tests with node --test
npm run check    # syntax-check every JS file and parse manifests
npm run audit    # static checks for i18n, safety, assets, precache and icons
npm run size     # measure the initial code transfer surface
npm run icons    # regenerate PWA icons (only when changing the mark)
```

Node.js 20 or newer is recommended (the project is tested with Node 24).

To try offline mode, open DevTools → Application → Service Workers, load the
app once, then switch the network to Offline and reload. Service-worker
registration is intentionally skipped on plain HTTP hosts; use HTTPS or
`localhost`.

---

## What is included

### Dashboard

- Monthly net profit, weighted margin, units and revenue
- Count-up hero, seven-day sparkline and quiet tracked/loss status chips
- Monthly goal progress in both the hero and the goal card
- Best and worst product, loss count, average daily profit
- Last 7 or 30 days profit chart drawn as hand-written SVG, with gridlines,
  gradients, rounded bars, a best-day label and touch tooltips
- Revenue/cost breakdown donut and per-product profit bars
- Fast sale logging: `+1` or a validated `+N` dialog, with one-shot undo
- Contextual tips and a first-run empty state
- Optional demo catalogue with 30 days of sample sales

### Products

- Search, category filter, loss-only filter and sorting
- Per-product net/unit, monthly net, margin, break-even and suggested price
- A plain-language result sentence and “where the money goes” breakdown per card
- Non-blocking warnings for zero price, cost above price, high commission and
  high returns
- Optional stock tracking with low-stock and out-of-stock states
- Validated add/edit form with a live profit preview, help and calculators
- Duplicate and delete with undo
- Per-product price simulator with a one-click “apply price” action
- CSV export of the product catalogue

### Guided help, calculators and glossary

- Every product-form and settings input has a 44 px `?` trigger
- Mobile bottom sheet, desktop popover; focus trap, Esc close, focus return
- Each entry explains what it is, where to find it, an example, a common
  mistake and, where useful, an example range that is explicitly not official
- Three one-tap calculators: ad cost per unit, return rate and commission
  percentage, with friendly empty/zero/absurd-input handling
- Searchable glossary, reachable from the bottom nav, sidebar and every help
  sheet; supports deep links such as `#/glossary?term=vat`
- Four-step first-use wizard with progress, back/next, live preview,
  skip-to-compact-form and a replay button in Settings

### Report

- Printable monthly summary and per-product breakdown
- Best/worst product, units, revenue, margin and loss count
- Print/PDF styles that remove app chrome

### Bulk import

- Paste tab-, semicolon- or comma-separated text (from a spreadsheet)
- Header detection and editable column mapping
- Quoted cells, decimal commas and Turkish grouping (`1.499,90`)
- Percentage values such as `18`, `18%` or `0,18`
- Preview of valid and invalid rows before importing
- Maximum 1,000 data rows per import

Accepted headers include the exported names (`commission_percent`,
`return_percent`, `low_stock_at`) plus Turkish and English aliases. Without a
header row, the default order is name, price, cost, commission, shipping,
units.

### Settings and data

- Live language, currency and theme switching
- Target margin, monthly profit goal and optional VAT mode
- Help on every settings field and a “replay setup wizard” action
- JSON backup/restore and product CSV export
- Reset with confirmation
- Product/import data counts

### Live mode

Live mode is opt-in. It needs a Cloudflare Worker with D1 and three secrets; see
[`docs/PHASE2_SETUP.md`](docs/PHASE2_SETUP.md) for the exact runbook.

- Telegram-code login (the bot sends a one-time 6-digit code).
- Read-only Trendyol connection validated before saving. Credentials are
  AES-GCM encrypted and never returned to the browser.
- Orders arrive from a bounded scheduler, in 14-day windows, resumable and
  idempotent. Backfill covers 30 days; nothing older than 90 days is requested.
- Today/week/month profit, per-order lines, product cost mapping, cost-missing
  counts, loss hunter and stock cover.
- Telegram commands (`/bugun`, `/zarar`, `/durdur`, `/baslat`, `/test`,
  `/yardim`) and quiet hours.
- Disconnect deletes the store and all dependent rows immediately; account
  deletion removes everything.
- Every live figure is labelled an estimate. Commission basis is UNVERIFIED
  until reconciled with a settlement statement.

### PWA and security

- Web app manifest, 192/512 px and maskable icons, Apple touch icon
- Versioned service-worker cache
- Network-first navigation with an offline `index.html` fallback
- Cache-first static assets
- Precache of the complete app shell and all runtime modules
- Strict CSP, no inline scripts/styles, no `innerHTML`
- All user strings rendered with DOM `textContent` or safe element creation
- Offline banner, branded loading skeleton, designed empty/error/success states
- 44 px minimum interactive targets and reduced-motion support

---

## Design system and brand

- Dark (default) and light palettes with a restrained cyan accent, green profit
  and red loss tokens.
- Three elevation levels, radii 12/16/24 px, an 8 px spacing scale and a
  system-ui type scale of 12/13/15/17/22/32/48 px.
- Money uses tabular numerals. Motion is 150–250 ms ease-out, with press
  feedback and reduced-motion equivalents.
- Mobile bottom navigation: Dashboard, Products, Report, Glossary, Settings.
  Desktop uses a sidebar and a sticky compact header. Content has a max width
  and respects safe-area insets.
- The logo is an original geometric almond eye with an iris ring, a pupil
  carrying a rising trend tick and one highlight. It is used in the header,
  favicon, PWA any/maskable icons, onboarding, loading and empty states, and the
  printed report. On first load the eye opens, blinks rarely and tracks a
  pointer by a few pixels; all of that is disabled for reduced motion.
- Icons are a single hand-written 1.75 px-stroke set. No emoji, icon fonts or
  third-party assets.

## Profit model and assumptions

All money values are in the selected display currency. Commission and return
rates are stored as fractions (`18% = 0.18`).

### Per unit

Let:

- `g` = gross sale price entered on the product
- `v` = VAT rate when VAT mode is enabled, otherwise `0`
- `p = g / (1 + v)` = VAT-exclusive revenue
- `c` = product cost
- `k` = commission rate
- `r` = return rate
- `s`, `o`, `a` = shipping, other and ad spend per order

Then:

```text
commission = p × k
net/unit   = (1 − r) × (p − c − commission) − s − o − a
margin     = net/unit ÷ p
monthlyNet = net/unit × monthlyUnits
```

Break-even revenue solves `net/unit = 0`:

```text
breakEvenNet = ((1 − r) × c + s + o + a) / ((1 − r) × (1 − k))
breakEvenGrossPrice = breakEvenNet × (1 + v)
```

Suggested revenue for a target net margin `m` solves `net/unit = m × p`:

```text
suggestedNet = ((1 − r) × c + s + o + a) / ((1 − r) × (1 − k) − m)
suggestedGrossPrice = suggestedNet × (1 + v)
```

When the denominator is zero or negative, the result is shown as unavailable
instead of returning `NaN` or infinity.

### VAT

VAT mode converts **only the sale price** to its VAT-exclusive value. Product
cost, commission, shipping and ad spend are assumed to be VAT-exclusive (or
VAT-recoverable) already. Break-even and suggested prices are converted back
to gross, price-entered terms so they can be compared with the marketplace
listing price.

This is a planning simplification, not a tax calculation. VAT rules, deductible
costs and marketplace fee structures vary. Confirm them with an accountant.

### Returns

The formula treats a return as losing the retained margin
`p − c − commission` on that unit, while shipping, other and ad costs are still
spent per order. It does not model refund timing, restocking, return shipping
subsidies or partial refunds. Use the return rate as an average planning
estimate.

### Monthly units vs. daily log

These are deliberately separate:

- **Monthly units** on a product is a manual forecast. It drives the headline
  monthly net, revenue, margin and report totals.
- **Daily log** entries are actual units recorded with the `+1`/`+N` actions.
  They drive the daily chart, today’s count and stock estimates.

Daily profit uses the product’s **current** unit economics. There are no
historical price snapshots, so editing a product changes all daily-chart
values, not only future sales.

### Stock estimate

For a tracked product:

- The last 30 calendar days of logged sales are summed.
- Elapsed days start at the first day with a logged sale in that window.
- `dailyAverage = logged units ÷ elapsed days`
- `daysLeft = floor(stock ÷ dailyAverage)`, or unavailable when there are no
  logged sales.
- Low stock means `stock <= lowStockAt`; zero stock is out of stock.

Existing stock is not automatically reconciled with historical sales. Enter a
current stock count whenever it changes.

### Number parsing

Editable fields are formatted without grouping so an unchanged value
round-trips exactly. Parsing is locale-aware: in Turkish `1.499` is one
thousand four hundred ninety-nine, while `1,499` is a decimal; English uses
the opposite convention. Invalid values are rejected rather than silently
turned into zero.

### Profit formula — Live mode (Trendyol)

The Worker and browser share `public/js/live/profit-engine.js`. All amounts are
integer **kuruş**; marketplace decimals are converted once, rounding half up,
and never summed as floats.

Trendyol order lines expose:

| Field | Use |
| --- | --- |
| `lineGrossAmount` | Gross line price before discounts. |
| `lineSellerDiscount` | Discount funded by the seller; reduces seller revenue. |
| `lineTyDiscount` | Discount funded by Trendyol; does **not** reduce seller revenue. |
| `lineUnitPrice` | Trendyol's computed line price; Amon uses it when present. |
| `commission` | Commission rate as a percentage (e.g. `13` = 13%). |
| `quantity`, `orderLineItemStatusName` | Unit count and line status. |
| `barcode`, `stockCode`, `productName` | Cost matching and display only. |
| `shipmentPackageId`, `orderNumber`, `shipmentPackageStatus`, `orderDate` | Order identity, status and date. |

Amon computes:

```text
sellerRevenueUnit = lineGrossAmount − lineSellerDiscount
                  = lineUnitPrice + lineTyDiscount
commissionUnit    = round(sellerRevenueUnit × commission / 100)
revenueUnit       = sellerRevenueUnit                    (VAT off)
                  = round(sellerRevenueUnit × 100 / (100 + vatRate)) (VAT on)
```

`commissionUnit` is **not** reduced by VAT, because marketplaces charge
commission on the VAT-inclusive price. The commission basis itself is
**UNVERIFIED** until a real settlement statement is reconciled; the UI labels
live profit as an estimate.

Per line:

```text
delivered:   profit = revenue − cost − commission − shipping − ad − other
open/transit: profit = round((1 − returnRate) × (revenue − cost − commission))
                       − shipping − ad − other
returned:    profit = −(shipping + ad + other)
cancelled/split/pending: profit = 0 and excluded
```

Returned lines reverse revenue and product cost but keep fees already spent.
Missing product cost sets `costMissing`, excludes the line from totals and
surfaces a count; it is never treated as zero. Customer names, addresses,
phones, emails and tax numbers are stripped before storage.

Status mapping: `Created`/`Picking`/`Invoiced` → open;
`Shipped`/`AtCollectionPoint`/`UnDelivered` → in transit; `Delivered` →
delivered; `Returned` → returned; `Cancelled`/`UnSupplied` → cancelled;
`UnPacked` → split; `Awaiting`/`Verified`/unknown → pending.

### Live sync boundaries

- Trendyol retains 3 months of orders and rejects a window longer than 14 days.
  Amon requests 30 days at first, splits them into 14-day windows and clamps any
  start date to 90 days.
- Cursors are saved only after the page batch commits, and resume with the same
  window. Upserts are idempotent on `(store_id, package_id)` and
  `(order_id, line_id)`.
- Day/week/month boundaries use Europe/Istanbul (UTC+3, no daylight saving).
- Per-store leases prevent overlapping cron runs from syncing the same store.
  `401`/`403` pauses the store as `invalid_credentials`; other failures back
  off exponentially up to 30 minutes; `429` honours `Retry-After`.

---

## Data and privacy

Local mode:

- State is stored under the `amon.state` localStorage key and validated on
  every load.
- Corrupt, missing, future-version or blocked storage falls back safely; the
  app can still run in memory and shows a storage warning.
- No network request carries user data. The only requests are for the app's
  own static assets on the same origin.
- JSON backups contain all products, daily log entries and settings. Restoring
  a backup replaces the current state after confirmation.
- Changing display currency does **not** convert stored values. Choose the
  currency before entering prices, or re-enter them.
- Browser data clearing, private browsing and localStorage quotas can remove
  or block persistence. Export a JSON backup regularly.

Live mode adds, only after you opt in:

- A Telegram chat ID, username, locale, plan and alert settings.
- AES-GCM-encrypted Trendyol API credentials and store metadata.
- Profit-only order and line fields: package/order ids, barcode, SKU, product
  name, quantities, amounts, commission, status and dates.
- Hashed session ids, hashed IPs and short-lived rate-limit counters.

Live mode never stores customer names, addresses, phones, emails or tax
numbers. It has no advertising, analytics or third-party scripts. The Worker
talks only to the exact Trendyol hosts and `api.telegram.org`. Disconnecting a
store or deleting the account removes the related rows immediately, including
the encrypted credentials. The in-app privacy notice is a **draft** and is
marked for KVKK/legal review before public launch.

Limits: 500 products, 5,000 daily log entries and 1,000 imported rows per
batch. When the daily log exceeds its limit, the oldest entries are trimmed.

---

## Deploy to Cloudflare Workers

The repository is ready for a [Cloudflare Workers static-assets](https://developers.cloudflare.com/workers/static-assets/)
deployment. Local mode is a pure static site: there is no build command and the
asset directory is `public/`. Live mode additionally runs the Worker bundled
from `src/worker/index.js` and needs D1 plus three secrets.

### Direct upload with Wrangler

```bash
cd ~/amon-app
npx wrangler login
npx wrangler deploy
```

`wrangler.toml` declares:

```toml
name = "amon"
compatibility_date = "2026-11-17"
main = "src/worker/index.js"

[assets]
directory = "./public"
binding = "ASSETS"
run_worker_first = ["/api/*"]

[triggers]
crons = ["*/5 * * * *"]
```

`run_worker_first` sends only `/api/*` through the Worker. Every other request,
including the app shell, is served directly from the asset layer, so local mode
still works without D1 or secrets.

For Live mode, create D1, apply migrations, set secrets and register the
Telegram webhook exactly as described in
[`docs/PHASE2_SETUP.md`](docs/PHASE2_SETUP.md). The D1 binding name is `DB`; no
database id is committed.

After the first deploy, the app is available at
`https://amon.<your-subdomain>.workers.dev`. HTTPS is provided by Workers, so
the service worker and install prompt can work. To validate the configuration
without uploading, run:

```bash
npx wrangler deploy --dry-run
```

### Git integration

Connect a repository containing this folder to Workers Builds. Set the build
command to *(empty)* and the deploy command to `npx wrangler deploy`; run it
from the repository root. Static-only hosting needs no environment variables.
Live mode needs `ENCRYPTION_KEY`, `TELEGRAM_BOT_TOKEN` and
`TELEGRAM_WEBHOOK_SECRET` set as Worker secrets, never as committed build
variables.

`public/_headers` is uploaded alongside the assets and applies the CSP and
security headers. Workers static assets reads `_headers` from the asset
directory. If you host the same files elsewhere, reproduce those headers at the
hosting layer; the meta CSP in `index.html` covers most of them but not the
HTTP-only headers.

### Updating a release

1. Run `npm run sw:hash` whenever precached files change. It stamps the build
   hash and bumps the patch version when needed; the audit fails on a stale
   hash.
2. Run `npm test`, `npm run check`, `npm run audit` and `npm run secret-scan`.
3. Deploy again. The old cache is deleted on activation, and open clients are
   offered a reload.

The service worker uses relative URLs, so the app can live at a domain root or
in a static subdirectory as long as the whole `public/` tree is deployed
together. Hash-based routing (`#/dashboard`, `#/products`, `#/report`,
`#/settings`, `#/live/*`) means no SPA rewrite rule is required.

---

## Project layout

```text
public/
  index.html              app shell, boot skeleton and CSP
  manifest.webmanifest    PWA metadata
  sw.js                   versioned offline cache
  _headers                Cloudflare Workers headers
  css/                    design tokens, products, dashboard, screens, guides, live, print
  icons/                  eye favicon and PWA/platform icons
  js/
    app.js                routing, state actions, dialogs, import/export, offline
    config.js             brand, limits, defaults, locales
    numbers.js            locale-aware parsing
    profit.js             pure profit math
    storage.js            validation, migration and resilient localStorage
    analytics.js          summaries, daily series, stock estimates
    sales.js              sale recording and one-shot undo
    product-actions.js    add/update/duplicate/delete/restore/price
    product-form.js       validated editor, help triggers, calculators, preview
    product-insights.js   result sentences, breakdown bars and warnings
    calculators.js        pure ad/return/commission math
    calculators-ui.js     calculator dialogs
    help.js               accessible help sheet/popover
    onboarding.js         four-step first-use wizard
    demo.js               deterministic demo catalogue
    bulk.js               pure import parsing and validation
    bulk-import.js        three-step import UI
    csv.js                CSV parsing helpers and product export
    charts.js             product profit bars and cost donut
    daily-chart.js        daily bars, gridlines and touch tooltip
    chart-utils.js        chart helpers and one-time draw tracking
    sparkline.js          hero seven-day trend
    eye.js                subtle pupil tracking
    i18n.js               translator
    locales/              tr.js, en.js, help.*, glossary.*
    views/                dashboard, products, report, glossary, settings
    live/                 Live store, API client, views and shared profit engine
src/
  worker/                 Worker entry, routes, auth, sync, marketplaces, scheduler
migrations/               forward-only D1 schema files, applied in order
docs/
  PHASE2_SETUP.md         BotFather, D1, secrets, webhook, verification, rollback
tests/                    node --test suites and the node:sqlite D1 shim
scripts/                  server, check, audit, secret scan, SW hash, webhook, icons
wrangler.toml             Worker entry, assets routing and the five-minute cron
MANUAL_QA.md              phone checklist for browser-level checks
```

---

## Tests and verification

```bash
npm test
npm run check
npm run audit
npm run secret-scan
```

The suites cover number parsing and formatting, local and live profit math
(including losses, VAT, returns, extremes and missing costs), storage migration
and corruption, i18n key parity, help/glossary integrity, calculators,
analytics, sale recording/undo, CSV and bulk import, product actions, demo
data, auth and hashed sessions, Origin/CSRF checks, body limits, rate limits,
credential encryption and deletion, Store/product/account routes, Trendyol
parsing and SSRF allowlists, sync cursors/leases/backoff, the bounded
scheduler, Telegram commands, Worker import closure and no-binding boot. The
latest local run passed **199 tests across 26 files**.

`npm run check` syntax-checks every JavaScript file (browser, Worker, scripts
and tests) and parses JSON.
`npm run audit` additionally verifies:

- Turkish/English key parity, help-entry completeness and glossary references,
  including every `live.*` key and live input
- help coverage for every product-form, settings and connection input
- no hard-coded UI text outside the locale/help files
- no `innerHTML`, `outerHTML`, `document.write`, `eval` or `new Function`
- no unsafe Worker `console.*` call that could print a body, header or secret
- no unexpected external URL, with exact marketplace host/GET/redirect rules
- every Worker import resolves, is relative, explicit and free of Node built-ins
- migrations are contiguous and apply cleanly to an empty SQLite database
- Wrangler declares `main`, `ASSETS`, `/api/*` Worker-first routing and the cron,
  with no placeholder D1 id
- every HTML/manifest reference exists and is precached
- the service-worker build hash matches the precached bytes
- every browser module imported from `app.js` resolves and is precached
- PNG icon dimensions and the manifest’s any/maskable icon set

`npm run secret-scan` checks the working tree and full git history for private
keys, bot tokens, cloud keys and assigned credentials.

### Size

`npm run size` measures the initial HTML, CSS, manifest and JavaScript code
surface. Latest measurement:

| Measure | Size |
| --- | ---: |
| Files | 63 |
| Raw | 484.6 KB |
| Gzip | 138.3 KB |
| Brotli | 120.5 KB |

That is below the ~150 KB compressed target for the code surface. The five PNG
icons add about 184 KB and are fetched separately on install or platform
demand, so they are excluded from the code-surface figure. No third-party
runtime code is loaded.

### What was and was not verified

Verified locally:

- 199/199 tests pass across 26 files.
- All 123 JavaScript files pass `node --check`; JSON manifests parse.
- All 71 service-worker precache entries exist, and every manifest icon path
  exists.
- The audit reports clean i18n/live/help/glossary parity, logging, imports,
  migrations, Wrangler config, marketplace allowlist, precache, SW build hash
  and icon dimensions.
- The secret scan is clean across the working tree and full git history.
- The local HTTP server returns the shell and assets and returns 404 for
  unknown paths.
- No `innerHTML`, `outerHTML` or external runtime URLs in application source.

**Not verified in a real browser or against a live account:** this development
environment has no browser, no compatible `workerd` and no Trendyol seller
account. Visual layout at 360/390/768/desktop widths, console errors, focus
traps and focus return, bottom sheets/popovers, chart tooltips, print/PDF
output, service-worker install/update, offline reload, PWA installability, iOS
safe areas, logo animation and reduced-motion behaviour were checked only by
static inspection. The live Trendyol round trip, Telegram webhook delivery,
commission settlement basis and D1 behaviour under real traffic are also
unverified. `MANUAL_QA.md` is the phone checklist; `docs/PHASE2_SETUP.md` is the
deployment runbook. Do not treat a release as production-ready until both pass.

## Decisions

- **Vanilla ES modules, no build step.** Keeps the code inspectable, portable
  and zero-cost to host. The trade-off is manual DOM work and no framework
  tooling.
- **Pure logic first.** Profit, analytics, sales, storage, CSV and import
  mapping are DOM-free modules. This makes the math testable and reusable by a
  future import/worker pipeline.
- **Local-first, single user.** No account or sync. Data ownership is explicit,
  but data is tied to one browser profile and needs manual backups.
- **Locale-aware, not locale-assumed.** Turkish and English parsing differ in
  ways that can silently corrupt prices, so editable numbers and display
  numbers use separate formatting paths.
- **Separate forecast from ledger.** Monthly units are a forecast; daily
  entries are actuals. This avoids pretending that a monthly estimate is a
  transaction history, but it also means the two surfaces answer different
  questions.
- **Conservative VAT model.** Converting only the sale price is easy to
  explain and avoids inventing recoverable VAT on costs. It is documented
  rather than presented as tax advice.
- **Hash routing and relative assets.** Works on static hosts and subpaths
  without rewrite rules. The manifest brand name is static, while the UI
  tagline comes from `config.js`.
- **CSP-hardened rendering.** No unsafe HTML insertion, no inline scripts or
  styles, and no third-party runtime fetches. All downloads are generated
  locally from Blobs.
- **Manual service-worker versioning.** A build-free app cannot hash filenames
  automatically; `npm run sw:hash` is the deliberate release step and the audit
  fails on a stale build hash.
- **Hand-written SVG charts.** Avoids a chart library and its payload, at the
  cost of maintaining the small drawing layer. Daily bars, the product
  breakdown and the donut each expose a hidden text table.
- **Live mode is separate and opt-in.** The Worker is only invoked for `/api/*`;
  local mode keeps no account, no backend and no network. Live credentials are
  encrypted at rest, never returned to the browser, and deleting the account
  deletes every dependent row.

## Roadmap

### Phase 1 — shipped

Guided profit dashboard, help sheets, calculators, wizard, glossary, products,
report, settings, bulk import, CSV/JSON, demo data, sale undo, TR/EN, themes,
offline PWA, strict CSP, eye brand and pure-math tests.

### Phase 2 — implemented, live verification pending

- Telegram-code login and hashed sessions
- Read-only Trendyol order sync, encrypted credentials and D1 storage
- Idempotent upserts, resumable 14-day windows, 90-day clamp and leases
- Live dashboard, cost mapping, loss hunter, stock cover and privacy draft
- Telegram commands, quiet hours and alert digests
- Bounded five-minute scheduler with retry/backoff

A real seller account, a Cloudflare deployment with D1/secrets, and the phone
pass are still required. See `docs/PHASE2_SETUP.md` and `PROGRESS.md`.

## Known limits

- **No real-browser verification yet** (see above).
- **Live mode needs a configured Worker.** Without D1/secrets every `/api/*`
  route returns `503 backend_not_configured`; local mode is unaffected.
- **Commission basis is UNVERIFIED** until reconciled with a Trendyol
  settlement statement. Live profit is an estimate.
- **Trendyol only.** No other marketplace adapter exists in Phase 2, and sync
  is read-only: Amon never changes orders, prices or stock on the marketplace.
- **No key rotation UI.** Rotating `ENCRYPTION_KEY` requires reconnecting every
  store and invalidates all sessions.
- **localStorage only in local mode:** no cross-device sync, no server backup,
  and quotas can block writes. The app warns but cannot recover deleted browser
  data.
- **No historical unit economics:** charts recompute past days with current
  product prices and costs.
- **No order-level ledger:** returns and fees are averages, not reconciled
  settlements.
- **Monthly units are manual:** they are not derived from the daily log.
- **Demo stock is illustrative:** generated demo sales do not decrement the
  demo stock counts.
- **VAT is simplified** and is not a substitute for marketplace statements or
  professional tax advice.
- **Bulk import accepts pasted text, not `.xlsx` files**, and stops at 1,000
  rows per batch.
- **One display currency at a time:** changing currency formats values; it
  does not convert them.
- **Service-worker update requires a version bump** for changed precached
  assets.
- **No multi-user or permission model.**
