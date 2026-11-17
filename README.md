# Amon

**Know your real profit.** Amon is a small, local-first profit dashboard for
marketplace sellers. It turns sale price, product cost, commission, shipping,
ads and returns into the number that actually matters: net profit per unit and
per month.

The app is a static, installable PWA built with plain HTML, CSS and modern
JavaScript. There is no framework, build step, CDN, account, analytics or
backend. All data stays in the browser.

- Turkish (default) and English UI
- TRY, USD and EUR formatting
- Dark (default) and light themes
- Desktop, tablet and 360 px-and-up mobile layouts
- Offline support after the first visit on HTTPS or localhost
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
- Monthly goal progress
- Best and worst product, loss count, average daily profit
- Last 7 or 30 days profit chart drawn as hand-written SVG
- Revenue/cost breakdown donut and per-product profit bars
- Fast sale logging: `+1` or a validated `+N` dialog, with one-shot undo
- Contextual tips and a first-run empty state
- Optional demo catalogue with 30 days of sample sales

### Products

- Search, category filter, loss-only filter and sorting
- Per-product net/unit, monthly net, margin, break-even and suggested price
- Optional stock tracking with low-stock and out-of-stock states
- Validated add/edit form with a live profit preview
- Duplicate and delete with undo
- Per-product price simulator with a one-click “apply price” action
- CSV export of the product catalogue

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
- JSON backup/restore and product CSV export
- Reset with confirmation
- Product/import data counts

### PWA and security

- Web app manifest, 192/512 px and maskable icons, Apple touch icon
- Versioned service-worker cache
- Network-first navigation with an offline `index.html` fallback
- Cache-first static assets
- Precache of the complete app shell and all runtime modules
- Strict CSP, no inline scripts/styles, no `innerHTML`
- All user strings rendered with DOM `textContent` or safe element creation
- 44 px minimum interactive targets and reduced-motion support

---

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

---

## Data and privacy

- State is stored under the `amon.state` localStorage key and validated on
  every load.
- Corrupt, missing, future-version or blocked storage falls back safely; the
  app can still run in memory and shows a storage warning.
- No network request carries user data. The only requests are for the app’s
  own static assets on the same origin.
- JSON backups contain all products, daily log entries and settings. Restoring
  a backup replaces the current state after confirmation.
- Changing display currency does **not** convert stored values. Choose the
  currency before entering prices, or re-enter them.
- Browser data clearing, private browsing and localStorage quotas can remove
  or block persistence. Export a JSON backup regularly.

Limits: 500 products, 5,000 daily log entries and 1,000 imported rows per
batch. When the daily log exceeds its limit, the oldest entries are trimmed.

---

## Deploy to Cloudflare Workers

The repository is ready for a [Cloudflare Workers static-assets](https://developers.cloudflare.com/workers/static-assets/)
deployment. It is a pure static site: there is **no build command**, no
Worker script, and the asset directory is `public/`. No paid service is
required.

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

[assets]
directory = "./public"
```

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
from the repository root. No environment variables or secrets are needed.

`public/_headers` is uploaded alongside the assets and applies the CSP and
security headers. Workers static assets reads `_headers` from the asset
directory. If you host the same files elsewhere, reproduce those headers at the
hosting layer; the meta CSP in `index.html` covers most of them but not the
HTTP-only headers.

### Updating a release

1. Bump `VERSION` in `public/sw.js` whenever precached files change.
2. Run `npm test`, `npm run check` and `npm run size`.
3. Deploy again. The old cache is deleted on activation, and open clients are
   offered a reload.

The service worker uses relative URLs, so the app can live at a domain root or
in a static subdirectory as long as the whole `public/` tree is deployed
together. Hash-based routing (`#/dashboard`, `#/products`, `#/report`,
`#/settings`) means no SPA rewrite rule is required.

---

## Project layout

```text
public/
  index.html              app shell and CSP
  manifest.webmanifest    PWA metadata
  sw.js                   versioned offline cache
  _headers                Cloudflare Workers headers
  css/                    design system, products, dashboard, screens, print
  icons/                  PWA and platform icons
  js/
    app.js                routing, state actions, dialogs, import/export
    config.js             brand, limits, defaults, locales
    numbers.js            locale-aware parsing
    profit.js             pure profit math
    storage.js            validation, migration and resilient localStorage
    analytics.js          summaries, daily series, stock estimates
    sales.js              sale recording and one-shot undo
    product-actions.js    add/update/duplicate/delete/restore/price
    product-form.js       validated editor and preview
    bulk.js               pure import parsing and validation
    bulk-import.js        three-step import UI
    csv.js                CSV parsing helpers and product export
    demo.js               deterministic demo catalogue
    onboarding.js         first-run guide
    charts.js             hand-written SVG charts
    i18n.js               translator
    locales/              tr.js and en.js dictionaries
    views/                dashboard, products, report, settings
tests/                    node --test suites
scripts/                  local server, checks, size report, icon generator
```

---

## Tests and verification

```bash
npm test
npm run check
```

The pure suites cover number parsing and formatting, profit math (including
losses, VAT, extreme inputs and impossible targets), storage migration and
corruption, i18n key parity, analytics, sale recording/undo, CSV handling,
bulk import validation, product actions and demo data. The latest local run
passed **77 tests across 10 files**, and `npm run check` syntax-checked **32
JavaScript files**.

### Size

`npm run size` measures the initial HTML, CSS, manifest and JavaScript code
surface. Latest measurement:

| Measure | Size |
| --- | ---: |
| Files | 33 |
| Raw | 274.8 KB |
| Gzip | 75.4 KB |
| Brotli | 65.5 KB |

That is below the 120 KB compressed target for the code surface. The six icon
files add about 48 KB in total; browsers fetch them separately (on install or
platform demand), so they are not included in the code-surface figure. No
third-party runtime code is loaded.

### What was and was not verified

Verified locally:

- 77/77 pure-logic tests pass.
- All 32 JavaScript files pass `node --check`; JSON manifests parse.
- All 40 service-worker precache entries exist, and every manifest icon path
  exists.
- The local HTTP server returns the shell and assets and returns 404 for
  unknown paths.
- No `innerHTML`, `outerHTML` or inline style attributes in application source.

**Not verified in a real browser:** this development environment has no
browser installed. Visual layout at 360/390/768/desktop widths, console
errors, focus/keyboard behavior, dialog interaction, chart rendering,
print/PDF output, service-worker install/update, offline reload, PWA
installability and iOS safe-area behavior were checked only by static
inspection. Run the manual checklist below in a browser before treating a
release as production-ready.

### Manual browser checklist

1. Load at 360, 390, 768 and desktop widths in both themes and languages.
2. Walk through onboarding, add/edit/duplicate/delete a product, and undo.
3. Log `+1` and `+N`, exceed stock and undo; confirm today and stock values.
4. Search/filter/sort, test the loss-only filter and price simulator.
5. Paste a mixed Turkish/English spreadsheet into bulk import; fix mapping;
   preview and import.
6. Export JSON/CSV, reset, restore the JSON backup, and verify counts.
7. Open the report, print to PDF, and check the table and page breaks.
8. Build and serve the app over HTTPS (or localhost), then test install,
   offline reload and the update toast.
9. Check the console for CSP violations and storage warnings.
10. Test the iOS home-screen icon, safe areas and bottom navigation.

---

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
  automatically; bumping `VERSION` is the deliberate release step. The current
  cache is `amon-static-v1.0.0`.
- **Hand-written SVG charts.** Avoids a chart library and its payload, at the
  cost of maintaining the small drawing layer.

## Known limits

- **No real-browser verification yet** (see above).
- **localStorage only:** no cross-device sync, no server backup, and quotas can
  block writes. The app warns but cannot recover deleted browser data.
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
