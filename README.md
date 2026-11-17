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
- Guided help on every input, three one-tap calculators and a searchable glossary
- First-use wizard, plain-language live profit results and gentle warnings
- Original eye logomark, live charts and designed loading/empty/error/offline states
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
2. Run `npm test`, `npm run check`, `npm run audit` and `npm run size`.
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
  index.html              app shell, boot skeleton and CSP
  manifest.webmanifest    PWA metadata
  sw.js                   versioned offline cache
  _headers                Cloudflare Workers headers
  css/                    design tokens, products, dashboard, screens, guides, print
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
tests/                    node --test suites
scripts/                  local server, check, audit, size report, icon generator
MANUAL_QA.md              phone checklist for browser-level checks
```

---

## Tests and verification

```bash
npm test
npm run check
npm run audit
```

The pure suites cover number parsing and formatting, profit math (including
losses, VAT, extreme inputs and impossible targets), storage migration and
corruption, i18n key parity, help/glossary integrity, calculators, analytics,
sale recording/undo, CSV handling, bulk import validation, product actions and
demo data. The latest local run passed **89 tests across 11 files**.

`npm run check` syntax-checks every JavaScript file and parses JSON.
`npm run audit` additionally verifies:

- Turkish/English key parity, help-entry completeness and glossary references
- help coverage for every product-form and settings input
- no hard-coded UI text outside the locale/help files
- no `innerHTML`, `outerHTML`, `document.write`, `eval` or `new Function`
- no unexpected external URLs
- every HTML/manifest reference exists and is precached
- every module imported from `app.js` resolves and is precached
- PNG icon dimensions and the manifest’s any/maskable icon set

### Size

`npm run size` measures the initial HTML, CSS, manifest and JavaScript code
surface. Latest measurement:

| Measure | Size |
| --- | ---: |
| Files | 46 |
| Raw | 361.7 KB |
| Gzip | 103.4 KB |
| Brotli | 89.9 KB |

That is below the ~150 KB compressed target for the code surface. The five PNG
icons add about 184 KB and are fetched separately on install or platform
demand, so they are excluded from the code-surface figure. No third-party
runtime code is loaded.

### What was and was not verified

Verified locally:

- 89/89 pure-logic tests pass.
- All 46 JavaScript files pass `node --check`; JSON manifests parse.
- All 54 service-worker precache entries exist, and every manifest icon path
  exists.
- The audit reports clean i18n/help/glossary parity, imports, precache and
  icon dimensions.
- The local HTTP server returns the shell and assets and returns 404 for
  unknown paths.
- No `innerHTML`, `outerHTML` or external runtime URLs in application source.

**Not verified in a real browser:** this development environment has no
browser installed. Visual layout at 360/390/768/desktop widths, console
errors, focus traps and focus return, bottom sheets/popovers, chart tooltips,
print/PDF output, service-worker install/update, offline reload, PWA
installability, iOS safe areas, logo animation and reduced-motion behaviour
were checked only by static inspection. `MANUAL_QA.md` is the phone checklist
for everything static checks cannot prove. Do not treat a release as
production-ready until that checklist passes.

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
  cache is `amon-static-v1.3.0`.
- **Hand-written SVG charts.** Avoids a chart library and its payload, at the
  cost of maintaining the small drawing layer. Daily bars, the product
  breakdown and the donut each expose a hidden text table.
- **No Phase 2 implementation yet.** Trendyol API sync, Telegram notifications
  and automatic profit updates are documented as future work only; credentials
  must never ship in the app.

## Roadmap

### Phase 1 — shipped

Guided profit dashboard, help sheets, calculators, wizard, glossary, products,
report, settings, bulk import, CSV/JSON, demo data, sale undo, TR/EN, themes,
offline PWA, strict CSP, eye brand and pure-math tests.

### Phase 2 — future, not now

- Secure Trendyol seller API connection (seller ID, API key and secret)
- Scheduled order sync and automatic profit updates
- Telegram notifications for low profit, stock and returns

Credentials must never be committed or stored in plain text in the app. Design
the security and storage model before writing any Phase 2 code. Nothing in this
repository implements Phase 2 today.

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
