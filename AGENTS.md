# AGENTS.md

Project memory for anyone (human or AI) continuing work on Amon. Read this
first, then `PROGRESS.md`, then `README.md`.

## What Amon is

Amon is a local-first **profit dashboard for people who are new to selling on
online marketplaces**. It turns sale price, product cost, commission, shipping,
ads and returns into the number that matters: real net profit per unit and per
month. The interface teaches while the seller types, in plain language, without
pretending to be official tax or marketplace advice.

Phase 2 adds an optional **Live mode**: Telegram-code login, read-only Trendyol
order sync, D1 storage and Telegram alerts. Local mode stays free, offline and
unchanged, and must keep working with no backend, bindings or secrets.

- Turkish is the default language; English is a full peer, not an afterthought.
- Default currency TRY (USD and EUR supported). Dark theme is the default.
- Audience reading level: a smart 16-year-old. Short sentences, no unexplained
  jargon, warm and non-patronising.
- Feel: a calm, precise fintech/analytics product. Premium, not childish, not
  neon, not gimmicky.

## Hard constraints

- **Work only inside `~/amon-app`.** Never read, modify, move or delete
  `~/amon-code`, `~/aamon-ai`, or anything else outside this directory.
- **Extend, do not rewrite.** Phase 1 works and is deployed. Keep existing
  behaviour, formulas, storage keys and tests working.
- **Zero cost and zero dependencies.** No npm runtime packages, no CDN, no
  third-party fonts, scripts, images or analytics. `npm install` must remain
  unnecessary. Automation scripts may use only Node built-ins.
- **Vanilla ES modules, no build step.** The browser loads `public/` directly.
  Wrangler bundles `src/worker/index.js` at deploy time; there is no local
  build pipeline.
- **Strict CSP** in `public/index.html` and `public/_headers`. Inline `<style>`
  and inline event handlers are not allowed. Inline SVG created through the DOM
  is fine.
- **Offline PWA.** After the first HTTPS visit, the app must work from the
  service-worker cache. Every precached path must exist.
- **`localStorage` access stays inside `try/catch`** (see `storage.js`).
  Storage failure must degrade to a friendly warning, never a crash.
- **Never insert user input with `innerHTML`.** Do not use `outerHTML`, `eval`
  or `document.write`. Build nodes with `el()` / `svg()` from `dom.js` and set
  text with `textContent`.
- **Every user-visible string lives in i18n.** Turkish and English dictionaries
  must have exact key parity. Help copy lives in dedicated data modules, not UI
  files.
- **No new persisted fields without a schema bump and migration.** Existing
  saved data under `amon.state` must always load.
- **Files stay small**, roughly under 250 lines where practical. Split modules
  instead of growing monoliths.
- **Profit math stays pure and DOM-free.** Calculators belong in the pure
  module pattern with `node --test` coverage.
- **Performance budget:** initial code transfer under ~150 KB compressed,
  excluding icons. No layout thrash; lists use event delegation.
- **Accessibility:** AA contrast in both themes, 44 px tap targets, visible
  focus, semantic landmarks, `aria-live` for dynamic results, reduced motion
  respected.
### Phase 2 security and data rules

- All SQL is parameterised. Dynamic SQL may only splice fixed fragments or
  placeholder lists generated from array lengths, never user strings.
- Never log request bodies, `Authorization`, cookie values, Telegram updates,
  API keys, API secrets, login codes or webhook secrets. Worker `console.*`
  calls are audit-allowlisted and carry a literal label plus an error class,
  nothing else.
- Seller credentials are AES-GCM encrypted before insert and are never returned
  to the browser, not even masked. Serializers expose booleans and metadata
  only. `ENCRYPTION_KEY` is also the HMAC pepper for login codes, sessions and
  rate-limit keys.
- Sessions are stored as hashes. Cookies are `HttpOnly`, `SameSite=Strict`, and
  `Secure` on HTTPS. Every state-changing route requires a same-origin `Origin`
  header; the Telegram webhook instead requires Telegram's secret header.
- Login and store-connect attempts are rate limited per IP and per user.
  Request bodies are byte-capped at the stream, not only by `Content-Length`.
- Marketplace requests are GET-only to the exact hosts `apigw.trendyol.com` and
  `stageapigw.trendyol.com`, follow no redirects, and never accept a
  user-supplied URL. They are the only server-side marketplace egress besides
  `api.telegram.org`.
- Never store customer names, addresses, phones, emails or tax numbers.
  Marketplace payloads are reduced to profit fields before they touch D1.
- Disconnect and account deletion physically delete every dependent row,
  including encrypted credentials, orders, lines, sync state, notifications,
  sessions, login codes and user-scoped rate limits.
- `.gitignore` must cover `.dev.vars*`, `.env*`, `*.pem`, `*.key` and `*.crt`.
  `npm run secret-scan` checks the working tree and full git history.
- Schema changes require a new contiguous `migrations/NNNN_name.sql`; applied
  migrations are never edited. `npm run audit` applies the chain to an empty
  SQLite database.

## File map

### App shell and shared modules (`public/js/`)

| File | Responsibility |
| --- | --- |
| `app.js` | Bootstrap, hash routing, global state actions, dialogs, import/export, onboarding trigger, service-worker registration. |
| `config.js` | Brand, storage key, schema version, languages, currencies, themes, defaults, limits, example commission presets. |
| `i18n.js` | Dictionary lookup, plural handling and interpolation; `createTranslator(language)`. |
| `locales/tr.js` | Turkish UI dictionary (default language). |
| `locales/en.js` | English UI dictionary; must mirror every Turkish key. |
| `dom.js` | Tiny `el()` / `svg()` node builders; the only sanctioned DOM construction path. |
| `icons.js` | Inline 1.75 px-stroke SVG icon set and brand mark. |
| `eye.js` | Subtle pupil tracking for the living eye mark, disabled for reduced motion. |
| `ui.js` | Shared buttons, dialogs, toasts, empty states, badges, page headers. |
| `shell.js` | Sidebar, mobile bottom navigation, sticky topbar, warning banner, footer, skip link. |
| `format.js` | Locale money, number, percent and date formatting plus editable input values. |
| `numbers.js` | Tolerant decimal parsing, clamping and percent-field parsing. |
| `storage.js` | State shape, normalisation, migration chain, safe load/save/reset/import, `DataError`. |
| `profit.js` | Pure profit math: per-unit and monthly net, margin, break-even and target prices, VAT, breakdown. |
| `analytics.js` | Derivations over state: product rows, stock cover, monthly summary, daily series, units on a date. |
| `product-actions.js` | Pure add/update/delete/duplicate/restore/price actions on state. |
| `sales.js` | Pure daily-sale recording, merge, stock decrement and undo. |
| `product-form.js` | Product editor dialog, validation, presets, help triggers, calculator launchers and live result preview. |
| `help.js` | Accessible help sheet/popover, focus trap, Esc close and focus return. |
| `locales/help.tr.js`, `locales/help.en.js` | Per-input help copy (what, where, example, mistake, optional range) and help UI labels. |
| `locales/glossary.tr.js`, `locales/glossary.en.js` | Searchable glossary data, mirrored across languages. |
| `calculators.js` | Pure ad-cost, return-rate and commission math plus input warnings. |
| `calculators-ui.js` | Calculator dialogs and apply-to-field behaviour. |
| `product-insights.js` | Plain-language result sentence, cost breakdown bars and warning hints. |
| `onboarding.js` | Four-step first-use wizard with progress, live preview and compact-form skip. |
| `charts.js` | Product profit bars and cost-breakdown donut with gradients, rounded caps and hidden text tables. |
| `daily-chart.js` | Daily SVG bar chart, gridlines, value label, touch tooltip and hidden text table. |
| `chart-utils.js` | Shared chart helpers, unique gradient ids and one-time draw-in tracking. |
| `sparkline.js` | Hero seven-day profit sparkline with one-time draw-in. |
| `csv.js` | CSV export and import mapping helpers. |
| `bulk.js` | Pure bulk-import row parsing, validation and merge planning. |
| `bulk-import.js` | Bulk-import dialog, file reading and result summary. |
| `demo.js` | Deterministic demo product and sales-log seeding. |

### Views (`public/js/views/`)

| File | Responsibility |
| --- | --- |
| `dashboard.js` | Hero net profit, goal progress, sparkline, status chips, stat cards, sales, charts and tips. |
| `products.js` | Search/filter list, product cards, price simulator, empty states. |
| `report.js` | Monthly report, summary table, printable layout. |
| `settings.js` | Settings form, help triggers, language/currency/theme, target margin, goal, VAT and wizard replay. |
| `glossary.js` | Searchable glossary with deep-link target highlighting and live result count. |

### Live mode front end (`public/js/live/`)

| File | Responsibility |
| --- | --- |
| `api.js` | Same-origin JSON client, error mapping, session-aware requests. |
| `store.js` | Observable Live state, 45 s cache, request guards and retries. |
| `controller.js` | Live routes, actions, login/connect/disconnect flows and refresh. |
| `actions.js` | Pure-ish Live action helpers over the Live store. |
| `format.js` | Integer-kuruş money, percent and count formatting for Live. |
| `profit-engine.js` | Shared pure Trendyol line/total math; imported by the Worker **and** the browser. No DOM. |
| `ui.js` | Live-only cards, banners, status chips and shared pieces. |
| `dialogs.js` | Connect, import and confirmation dialogs. |
| `views/` | `login`, `connect`, `overview`, `orders`, `products`, `loss`, `stock`, `settings`, `privacy`. |

### Worker (`src/worker/`)

| File | Responsibility |
| --- | --- |
| `index.js` | Worker entry, `/api/health`, static `ASSETS` fallthrough, 503 gating and the `scheduled` handler. |
| `router.js` | Method/path matching, public routes, JSON errors and method handling. |
| `http.js` | JSON responses, byte-capped body reading, cookies, client IP and the Origin/CSRF gate. |
| `db.js` | D1 query/statement/batch helpers, `hasDb`, UUIDs and safe row access. |
| `auth.js` | Telegram-code issue/redeem, hashed sessions, sliding expiry, cookie issue/clear, logout. |
| `user.js` | Account lookup and public user serialization. |
| `ratelimit.js` | Atomic fixed-window counters used by login and connect. |
| `crypto.js` | AES-GCM credential encryption, HMAC login-code/session/IP hashing, constant-time compare. |
| `store-connect.js` | Read-only credential validation, encryption and store insert/update. |
| `stores.js` | Owner-scoped store queries and credential-free serialization. |
| `product-input.js` | Validation for cost, shipping, ad, other, VAT, returns and stock fields. |
| `plans.js` | Trial/Pro/Business access rules. |
| `live.js` | Istanbul-range aggregations, order/product/loss/stock queries. |
| `sync.js` | Durable backfill/incremental sync, 14-day windows, 90-day clamp, idempotent upserts, leases and failure backoff. |
| `scheduler.js` | Bounded cron tick: 3 stores, 4 pages, daily queue and digest caps. |
| `notifications.js` | Atomic dedupe queue, quiet hours and daily summaries. |
| `telegram.js` | Telegram `sendMessage` transport. |
| `bot.js`, `bot-text.js` | TR/EN commands, `/test`, mute/unmute and digest copy. |
| `time.js` | Europe/Istanbul day/week/month boundaries and formatting keys. |
| `marketplaces/client.js` | The only marketplace egress: GET-only, exact host allowlist, no redirects, retry/backoff. |
| `marketplaces/trendyol.js` | Stream URL/query, payload parsing that strips personal data, status mapping and validation. |
| `routes/` | `auth`, `stores`, `products`, `live`, `account`, `telegram` route tables. |

### Styles (`public/css/`)

| File | Responsibility |
| --- | --- |
| `style.css` | Design tokens, reset, typography, shell, navigation, buttons, forms, dialogs, toasts, utilities. |
| `dashboard.css` | Hero, stats, goal, dashboard panels, responsive dashboard layout. |
| `products.css` | Product cards, filters, simulator, badges, bulk import, product form extras. |
| `screens.css` | Report and settings screens, onboarding, print styles. |
| `guides.css` | Help sheets, glossary, calculators, wizard, live results, breakdowns and warnings. |
| `live.css` | Live login, connect, overview, orders, products, loss, stock, settings and privacy screens. |

### Static assets and tooling

| Path | Responsibility |
| --- | --- |
| `public/index.html` | App shell, meta CSP, manifest/icon links, boot skeleton. |
| `public/manifest.webmanifest` | PWA name, colors, standalone display and four icons (any + maskable). |
| `public/sw.js` | Versioned cache, precache list, navigation fallback and update flow. |
| `public/_headers` | Cloudflare security headers and CSP sent over HTTP. |
| `public/icons/*` | Eye favicon SVG, Apple touch icon, 192/512 any and maskable PNGs. |
| `migrations/NNNN_*.sql` | Contiguous, forward-only D1 schema migrations. Applied in filename order. |
| `docs/PHASE2_SETUP.md` | Exact BotFather, D1, migration, secret, webhook, verification and rollback runbook. |
| `scripts/serve.mjs` | Zero-dependency static server on port 4173. |
| `scripts/check.mjs` | Syntax-checks every JS file (browser, Worker, scripts, tests) and parses JSON manifests. |
| `scripts/audit.mjs` | Verifies i18n/live/help/glossary parity, hard-coded strings, unsafe APIs, logging, Worker imports, marketplace allowlist, migrations, Wrangler config, CSP/external URLs, precache, SW build hash and icon dimensions. |
| `scripts/secret-scan.mjs` | Scans the working tree and full git history for tokens, keys and assigned credentials. |
| `scripts/sw-build.mjs` | Hashes the exact precached bytes and exposes the shared build label. |
| `scripts/sw-hash.mjs` | Stamps `public/sw.js` with the build hash and bumps the patch version when it changes. |
| `scripts/set-telegram-webhook.mjs` | Registers, inspects or removes the Telegram webhook without printing the token. |
| `scripts/generate-icons.mjs` | Zero-dependency PNG rasterizer for brand icons. |
| `scripts/size.mjs` | Measures initial code transfer, raw/gzip/Brotli. |
| `tests/*.test.js` | `node --test` suites for pure logic, storage, routes, auth, security, sync, scheduler, Worker boot/bundle and CSV. |
| `tests/helpers/d1.mjs` | `node:sqlite` shim that implements the D1 API used by the Worker. |
| `README.md` | Feature, formula, design, audit, icon and deployment documentation. |
| `PROGRESS.md` | Live status, milestone log, rubric scores and unverified items. |
| `MANUAL_QA.md` | Phone checklist for things static checks cannot prove, including Live flows. |
| `wrangler.toml` | Worker entry, `ASSETS` binding, `/api/*` Worker-first routing and the five-minute cron. No committed D1 id. |

## Coding rules

1. Use `el()` and `svg()` from `dom.js`. Pass text via `{ text: value }`.
   Attribute values may be strings, numbers or `true` for boolean attributes.
2. Build interactive controls as real `<button>` elements, links for
   navigation. Icon-only controls need an accessible name.
3. Prefer event delegation on stable containers for lists and cards. Do not
   attach one listener per row when a delegated handler is possible.
4. Mutate application state only through the pure action modules, then call
   `saveAndRender()` from `app.js`.
5. Keep calculation functions pure: no DOM, no storage, no globals. Guard
   non-numeric, negative, zero, huge and missing values. Return friendly
   result objects rather than throwing for user input.
6. Add every new UI string to both locales in the same commit. Add help copy to
   both help data files. Never put literal user-facing English or Turkish in a
   view module.
7. New persistent data requires: a `SCHEMA_VERSION` bump in `config.js`, a
   `migrateNtoN+1` function in the chain in `storage.js`, normalisation, tests
   that load an old fixture, and documentation.
8. When precached assets change, run `npm run sw:hash` in the same commit; the
   audit fails if the service-worker `BUILD` hash is stale.
9. CSS uses the tokens in `style.css`. Do not invent one-off colors, radii,
   shadows or spacing. Money uses tabular numerals.
10. Motion must be disable-able with `prefers-reduced-motion: reduce`.
11. Keep the app usable on a 360 px screen and keyboard-only. Test logic and
    static invariants; record browser-level gaps in `MANUAL_QA.md`.
12. Worker code must stay bundleable: relative imports with explicit `.js`
    extensions, browser-standard globals and no Node built-ins. `npm test`
    walks the whole import graph from `src/worker/index.js`.
13. Live money stays integer kuruş. Never use floats for storage or totals.
    Format at the edge only. `profit-engine.js` is the single shared formula.
14. Every Worker route must gate on `hasDb`/secrets and fail with a friendly
    JSON `503 backend_not_configured`, never an unhandled exception.
15. Add a test with every security, sync or migration change. A rule that only
    exists in prose is not enforced.

## Commands

```bash
cd ~/amon-app
npm test            # node --test tests/*.test.js
npm run check       # syntax + JSON checks (browser, Worker, scripts, tests)
npm run audit       # full static audit, including Worker, migrations and SW hash
npm run secret-scan # working tree + full git history
npm run sw:hash     # stamp sw.js with the precache build hash
npm run serve       # http://localhost:4173
npm run size        # initial transfer measurement
npm run icons       # regenerate PWA/favicon PNGs from the mark
```

Node.js 20+ is recommended; the project is developed on Node 24.

## Deployment

- Host: **Cloudflare Workers static assets**, not Pages.
- Repo: `github.com/potato-opuss/amon`, branch `main`, private.
- `wrangler.toml`:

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

- Deploy from the repo root with `npx wrangler deploy`. The Worker is bundled
  from `src/worker/index.js`; no local build command runs.
- D1 is **not** committed. Add the real `[[d1_databases]]` binding with
  `binding = "DB"` from `npx wrangler d1 create amon`. Never commit a
  placeholder database id.
- Secrets: `ENCRYPTION_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`.
  Set them with `npx wrangler secret put NAME`. Full order of operations is in
  `docs/PHASE2_SETUP.md`.
- Register the Telegram webhook with `scripts/set-telegram-webhook.mjs` after
  deploy. The script never prints the token.
- Wrangler cannot run on this Android/Termux device because `workerd` has no
  Android arm64 build. Deployment currently happens from a compatible machine
  or CI. Validate statically here; never claim a live deploy was verified.
- The service worker uses relative URLs, so the app can live at a domain root
  or in a static subdirectory as long as all of `public/` is deployed together.
- Hash routes (`#/dashboard`, `#/products`, `#/report`, `#/settings`,
  `#/glossary`, `#/live/*`) need no SPA rewrite rule.

## Current product formulas (do not silently change)

### Local mode

- VAT mode converts **only the sale price** to its VAT-exclusive value. Costs,
  commission, shipping, other fees and ads are assumed VAT-exclusive.
- `netPerUnit = (1 - returnRate) * (price - cost - price * commission) - shipping - other - ad`
- Monthly net = `netPerUnit * units`. `units` is a **monthly forecast**, not
  actual sales.
- `dailyLog` is actual units per product per day. Today, daily charts and stock
  cover use the log. Monthly summary and report totals use product `units`.
- Stock cover uses logged units in the last 30 days divided by elapsed days
  since the first logged sale in that window.

### Live mode (Trendyol)

- Seller revenue = `lineGrossAmount - lineItemSellerDiscount`, equivalently
  `lineItemPrice + lineItemTyDiscount`. Trendyol-funded discount never reduces
  seller revenue.
- Commission = seller revenue × `commission / 100`. The commission basis is
  **UNVERIFIED** until reconciled with a real settlement statement.
- VAT, if enabled for a product, divides only live revenue by `1 + vatRate`.
  Commission stays on the gross seller revenue.
- Delivered lines get no extra return reserve. Open/in-transit lines use
  `(1 - returnRate) * (revenue - cost - commission) - shipping - ad - other`.
- Returned lines reverse revenue and product cost but keep shipping, ad and
  other spend. Cancelled/split/pending lines contribute nothing.
- Missing cost excludes the line from totals and surfaces a count; it is never
  invented as zero.
- All amounts are integer kuruş; convert marketplace decimals once, rounding
  half up. Never store or sum floats.
- Sync windows are at most 14 days and never start more than 90 days back
  (Trendyol retains 3 months). A cursor is saved only after its page batch
  commits and is resumed with the same window.
- Any formula change needs tests, README updates and a note in `PROGRESS.md`.

## Roadmap

### Phase 1 — shipped

Guided profit dashboard, products, report, settings, bulk import, CSV/JSON,
demo data, undo sale, TR/EN, themes, offline PWA, strict CSP, pure-math tests.

### Phase 2 — implemented, live verification pending

Telegram-code login, encrypted Trendyol credentials, read-only GET-only order
sync, D1 storage, idempotent upserts, per-store leases, bounded cron, Telegram
commands and alerts, Live dashboard, cost mapping, loss hunter, stock cover and
privacy draft. A real seller account, Cloudflare deployment and phone pass are
still required; see `PROGRESS.md` and `docs/PHASE2_SETUP.md`.

### Near-term quality work

The guided-input and premium-UI brief is implemented: help sheets, three
calculators, wizard, glossary, live results and warnings, the eye logomark,
hero/chart polish, states/motion, `scripts/audit.mjs` and `MANUAL_QA.md`.
Next is the manual phone pass. See `PROGRESS.md` for current state and
unverified items.
