# PROGRESS.md

Living project status. Update this after every milestone and before stopping.
`AGENTS.md` holds durable rules and the file map; this file holds state.

## Status

- Phase 1 is complete and deployed from `main` to Cloudflare Workers static
  assets.
- The guided-input and premium-UI refinement phase is complete.
- Phase 2 milestones 1–8 are implemented in the repository. Live end-to-end
  verification against a real Trendyol account and a deployed Worker is still
  pending.
- Tests: **199 passing** across 26 files (`npm test`).
- `npm run check`: syntax-checks 123 JavaScript files and parses JSON.
- `npm run audit`: passes i18n/live/help/glossary parity, hard-coded strings,
  unsafe APIs, Worker logging/imports, marketplace allowlist, migrations,
  Wrangler config, external URLs, imports, precache, SW build hash and icon
  dimensions (829 keys, 28 helped inputs, 15 glossary terms, 71 precache paths).
- Code size: **484.6 KB raw / 138.3 KB gzip / 120.5 KB Brotli**, 63 files,
  excluding the five PNG icons. Under the ~150 KB compressed budget.
- Service-worker cache version: `2.1.2` with a checked build hash.
- Live mode front end is integrated: mode switch, Telegram login, store
  connection, Today/Month hero, orders, products/cost gaps, loss hunter, stock
  cover, settings and the privacy draft all share the Live store.
- No browser is installed on this device. All visual, focus, PWA and animation
  claims are static/CSS/audit-level only until checked on a phone with
  `MANUAL_QA.md`. Live flows also need a real seller account and deployment; see
  `docs/PHASE2_SETUP.md`.

## Completed milestones

| Date | Milestone | Notes |
| --- | --- | --- |
| 2026-11-17 | Phase 1 app | Dashboard, products, report, settings, bulk import, demo data, sales undo, PWA, strict CSP, TR/EN. |
| 2026-11-17 | Private repo + Workers deploy fix | Replaced Pages-only config with Workers `[assets] directory = "./public"`; commit `119a7ef`. |
| 2026-11-17 | Step 0 handoff docs | Added `AGENTS.md` and this file; commit `a2b46e9`. |
| 2026-11-17 | Design tokens and shell | New dark/light tokens, elevation, radii, type scale, five-item bottom nav, sticky compact header, glossary route and data; commit `82c8ae0`. |
| 2026-11-17 | Eye logo and icons | Original almond-eye mark, lockup, open/blink/pupil life, favicon, 192/512 any and maskable PWA icons, boot/empty/print usage; commit `d2c2954`. |
| 2026-11-17 | Guided help, calculators and wizard | Help data + native-dialog sheets/popovers, 44 px triggers on every input, three pure calculators with tests, plain-language results and warnings, four-step wizard, glossary deep links. |
| 2026-11-18 | Live mode front end | Mode switch, Telegram-code login, read-only store connection, real Today/Month hero, order list with pagination, product cost editing and one-time local import, loss hunter, stock cover, live settings, privacy/KVKK draft, shared Live store with 45 s cache and error-retry guards, TR/EN strings and help, `live.css`; 4 formatting tests. |
| 2026-11-18 | Store, product and account APIs | Read-only credential validation, AES-GCM storage, immediate disconnect deletion, product cost mapping with batched recompute, one-time product import, settings PATCH and full account deletion that removes every row; 7 route tests. |
| 2026-11-18 | Telegram bot and scheduler | Telegram webhook with secret header, TR/EN commands, one-tap mute/unmute, digest alerts with cost-missing and loss warnings, quiet hours, daily 21:00 summary, atomic dedupe, and a bounded 5-minute scheduler with locks, backoff and fair ordering; 18 tests. |
| 2026-11-18 | Live profit queries | Istanbul day/week/month ranges, integer-kuruş totals, daily series, per-order list, product/unmatched breakdown, loss hunter and stock cover APIs with owner-only store access; 7 route tests. |
| 2026-11-18 | Trendyol adapter and sync engine | GET-only host-allowlisted client with retry/backoff, Trendyol stream adapter that strips personal data, pure live profit engine, resumable backfill/incremental sync, idempotent upserts, cost-missing handling, failure backoff and locks; 27 tests. |
| 2026-11-18 | Auth and Telegram login | One-time 6-digit codes (HMAC only), trial-pro users, hashed 256-bit sessions with sliding expiry, HttpOnly/SameSite cookies, Origin CSRF checks, per-IP/global login limits and graceful 503s; 15 auth/API tests. |
| 2026-11-18 | D1 schema, crypto and shim | Added the Phase 2 D1 schema, query helpers, AES-GCM credential crypto with key versioning, a node:sqlite D1 shim and 11 schema/crypto tests. |
| 2026-11-18 | Control system pass | Unified button sizes/states (44/36 px, pressed, focus, disabled, inline spinner), input/select/segmented/chip/badge rhythm and reduced-motion rules. |
| 2026-11-17 | Hero, charts, states and audit | Sparkline, tracked/loss chips, hero goal, chart gradients/gridlines/labels/tooltips/draw-in, loading skeleton, offline banner, press feedback, toast restyle, `scripts/audit.mjs`, `MANUAL_QA.md`. |
| 2026-11-19 | Milestone 8 truth check | `node --check` passed on all 116 JS/MJS files under `public/`, `src/`, `scripts/` and `tests/`; `npm test` 179/179; `npm run check` 63 files; `npm run audit` 829 i18n keys, 27 helped inputs, 15 glossary terms, 56 browser modules, 71 precache paths. No failures to fix. |
| 2026-11-19 | Milestone 8 bundle and config sanity | `wrangler.toml` now declares `main`, the `ASSETS` binding, `run_worker_first = ["/api/*"]` and a five-minute cron, and deliberately has no D1 binding or placeholder id. Added a recursive Worker import test and boot tests proving all feature APIs return `503 backend_not_configured` with no DB/secrets. |
| 2026-11-19 | Milestone 8 security pass | Byte-capped streamed JSON bodies, account deletion now also removes user-scoped rate-limit rows, `.gitignore` covers `.dev.vars`, `.env*`, `*.pem`, `*.key` and `*.crt`, and `npm run secret-scan` scans the working tree plus full git history. Added tests for Origin/CSRF on every mutating route, credential-free store serialization, exact marketplace host/path allowlists, CSP `connect-src 'self'`, byte limits and SQL-shaped input. |
| 2026-11-19 | Milestone 8 audit expansion | `npm run audit` now checks live.* i18n parity, the live help inputs, no-payload Worker console calls, recursive Worker imports, exact marketplace hosts and GET-only/redirect-free requests, contiguous migrations applied to an empty SQLite database, Wrangler `main`/assets/cron and placeholder D1 ids, a service-worker build hash that must be refreshed with `npm run sw:hash`, plus the existing asset/import/precache checks. |
| 2026-11-19 | Milestone 8 docs and runbook | Added `docs/PHASE2_SETUP.md` (BotFather, D1 id, ordered migrations, three secrets and random generation, webhook script, `/test`, rollback), expanded `AGENTS.md` with the Worker/Live file map and Phase 2 rules, updated README with the Live formula and sync boundaries, marked the privacy notice for KVKK/legal review, and added exact Live tap-through steps to `MANUAL_QA.md`. |
| 2026-11-19 | Milestone 8 risk review | Fixed `403` handling to pause a store as `invalid_credentials`, clamped backfill starts to Trendyol’s 90-day retention, persisted the cursor with its window so a bounded incremental run resumes the same range, and deduplicated repeated package ids within a page. Added tests for each, plus the existing idempotent upsert, 14-day window, Istanbul boundary, lease, backoff, kuruş rounding, cost-missing and cancelled/returned coverage. |

## Decisions locked in this phase

- Keep Phase 1 formulas: VAT converts only the sale price; costs/fees are
  VAT-exclusive.
- `units` remains a monthly forecast; `dailyLog` remains actual daily sales.
- Turkish default, TRY default, dark default.
- Deployment stays Workers static assets; no Pages settings.
- Help copy lives in dedicated modules, not in `locales/*.js` or views.
- Help UI is a native `<dialog>` so it stacks above the product-form modal;
  mobile uses a bottom sheet, desktop a positioned popover.
- Calculator results write fractions/percent back through the same field
  formatters as manual entry.
- Warnings are advisory and never block saving.
- Ranges are examples, never claims of official rates.
- The performance budget is measured as code transfer excluding icons.
- Local storage schema moves to version 2 only to add `settings.mode` and
  `settings.liveImported`; a version 1 payload migrates in place without
  touching products or `dailyLog`.
- Live totals are always integer kuruş and TRY, independent of the local
  currency setting. Live money is never converted.
- The Live profit formula follows the documented decisions: seller revenue is
  `lineGrossAmount - lineItemSellerDiscount`, commission is applied to that
  seller-discounted price, and commission basis remains UNVERIFIED until it is
  reconciled with a real settlement statement.
- Local mode remains free, offline and unchanged; Live mode is opt-in and
  requires a connected store.

## Rubric scores (1–5)

| Area | Score | Why |
| --- | --- | --- |
| Beginner clarity | 5 | Every input has plain-language help, examples and common mistakes; wizard, live sentences and glossary cover the first-run path. |
| Visual hierarchy | 4 | Hero, goal, stats and charts have a clear order; verified by static/CSS review only, not a real viewport. |
| Consistency | 5 | One token set, one icon set, mirrored TR/EN strings and shared state patterns. |
| Polish | 4 | Charts, states, motion and toasts are designed; browser-level rendering and timing remain unverified. |
| Accessibility | 4 | 44 px targets, focus return/trap, live regions, labels and reduced motion are implemented; screen-reader behaviour is unverified. |
| Performance | 5 | 120.5 KB Brotli code surface, no dependencies, no build step and no third-party runtime code. Live mode adds Worker CPU only when configured. |

No score is below 4, so no remediation pass was required.

## Known issues and risks

- Wrangler/`workerd` cannot run on this Android arm64 device
  (`Unsupported platform: android arm64 LE`). Dry-run deploys are impossible
  here.
- No browser, no DevTools. Focus traps, sheet/popover layout, chart tooltips,
  print layout, service-worker install/offline, PWA installability, safe-area
  insets, logo animation and language/theme switching while a dialog is open
  are unverified at runtime.
- The size budget is healthy but the chart layer now has several small modules;
  keep new visual work in focused files rather than growing `charts.js`.
- `scripts/audit.mjs` is regex-based. It catches the patterns we care about but
  is not a full parser; review new dynamic string sources manually.
- Local-first storage still means one browser profile and manual JSON backups.
- Live mode has never been run against a real Trendyol seller account, a real
  D1 database or a deployed Telegram webhook. Commission basis, real status
  transitions, backfill timing, worker CPU use and Telegram delivery remain
  unverified.
- `ENCRYPTION_KEY` rotation has no migration path. Rotating it makes existing
  store credentials unreadable and invalidates all sessions; stores must be
  reconnected.
- Telegram is the only login method. A user who loses access to the Telegram
  account loses the Amon account.
- The privacy notice is a draft and must be reviewed under KVKK before launch.

## Unverified without a real browser

- Focus trap, Esc close and focus return for help sheets/popovers.
- Bottom-sheet and popover layout at 360/390/768/1280 px in both themes.
- Chart draw-in, tooltips, value-label collision and text alternatives in a
  screen reader.
- Eye logo legibility at 16 px, maskable safe zone, favicon appearance.
- Eye open/blink/pupil tracking and reduced-motion suppression.
- Service-worker update, offline reload and PWA install on iOS/Android.
- Print report header and page breaks.
- Language/theme switch while a dialog or sheet is open.
- Real touch target sizes and safe-area behaviour with a notch.
- Storage-quota and blocked-storage behaviour on real browsers.
- Skeleton flash duration and perceived performance on a slow phone.
- Live Telegram login, session cookie flags, code expiry and one-time use.
- Live Trendyol validation, backfill, cursor resume, 401/403 pause, 429
  backoff and overlapping cron runs.
- Live profit against a real settlement statement, including the commission
  basis and returned-line handling.
- Telegram `/test`, command replies, quiet hours and digest delivery.
- Disconnect and account-deletion effects on real D1 rows.
- Worker CPU/subrequest use on the Free plan under a real sync load.

## Phase 2 — "Real Profit Engine" (implemented, verification pending)

Goal: connected Live mode with real Trendyol orders, D1 storage, Telegram login
and alerts. Local mode stays free, offline and unchanged.

Plan and milestone order:

1. Design-system pass for buttons, inputs, selects, segmented controls, toggles,
   chips, badges, dialogs and states.
2. D1 schema and migrations, query layer, AES-GCM credential crypto, D1-compatible
   test shim.
3. Telegram-code login, hashed sessions, cookie/CSRF/rate-limit rules.
4. GET-only Trendyol adapter with host allowlist, cursor sync, backfill and
   resumable sync state.
5. Pure live profit engine over real order lines, cost matching, VAT and return
   logic, integer kuruş.
6. Telegram bot webhook, commands, digests, notification dedupe, quiet hours and
   5-minute scheduler with a per-run budget.
7. Live-mode UI: connect, overview, orders, products/cost missing, loss hunter,
   stock cover, settings, privacy, local-product import.
8. Security pass, audit expansion, docs, manual QA and final review.

Constraints carried into Phase 2: no new npm dependencies; static app and Local
mode must keep working with no bindings or secrets; every money value is an
INTEGER in kuruş; marketplace calls are GET-only and host-allowlisted; customer
personal data is never stored; credentials are encrypted at rest and never
returned to the browser.

### Live profit formula (documented decision)

Trendyol's official order docs define discounts as:

- `lineItemPrice = lineGrossAmount - lineItemSellerDiscount - lineItemTyDiscount`
- `lineItemSellerDiscount` is funded by the seller.
- `lineItemTyDiscount` is funded by Trendyol and "does not affect the seller's
  revenue".

Amon therefore uses **seller revenue = lineGrossAmount - lineItemSellerDiscount**
(equivalently `lineItemPrice + lineItemTyDiscount`). The commission rate
(`commission`, e.g. `13` = 13%) is applied to that seller revenue. Trendyol's
docs give the rate but not an explicit commission basis; applying it to the
seller's discounted selling price is recorded here as **UNVERIFIED** until
checked against a real settlement statement. Amon labels every live number as an
estimate for this reason.

VAT and returns reuse Phase 1 logic:

- If VAT mode is on for a product, its live revenue is made VAT-exclusive with
  `revenue / (1 + vatRate)`; commission stays on the gross seller revenue
  because marketplaces charge it on the VAT-inclusive price.
- Delivered lines are final and get no extra return reserve.
- Open/in-transit lines reserve the product return rate:
  `(1 - r) * (revenue - cost - commission) - shipping - ad - other`.
- Returned lines reverse revenue and product cost but keep shipping, ad and
  other costs already spent.
- Cancelled, unsupplied and split (`UnPacked`) lines contribute nothing.
  Awaiting/Verified orders are held as pending and excluded from totals.

Costs and fees are VAT-exclusive, matching Phase 1. Unknown cost excludes the
line from totals and surfaces a count.

### Trendyol status mapping

| Trendyol status | Amon state | In totals |
| --- | --- | --- |
| `Created`, `Picking`, `Invoiced` | open | yes, return reserve |
| `Shipped`, `AtCollectionPoint`, `UnDelivered` | in transit | yes, return reserve |
| `Delivered` | delivered | yes, no reserve |
| `Returned` | returned | negative shipping/ad/other |
| `Cancelled`, `UnSupplied` | cancelled | no |
| `UnPacked` | split | no |
| `Awaiting`, `Verified` | pending | no |
| unknown | pending | no |

## Next move

Run `docs/PHASE2_SETUP.md` on a compatible machine with a real Trendyol seller
account, then complete sections 12–13 of `MANUAL_QA.md`. Do not claim live-API
verification, Telegram delivery, D1 behaviour or phone layout without that
run.
