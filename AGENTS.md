# AGENTS.md

Project memory for anyone (human or AI) continuing work on Amon. Read this
first, then `PROGRESS.md`, then `README.md`.

## What Amon is

Amon is a local-first **profit dashboard for people who are new to selling on
online marketplaces**. It turns sale price, product cost, commission, shipping,
ads and returns into the number that matters: real net profit per unit and per
month. The interface teaches while the seller types, in plain language, without
pretending to be official tax or marketplace advice.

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
  unnecessary.
- **Vanilla ES modules, no build step.** The browser loads `public/` directly.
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
- **No Phase 2 implementation now.** Trendyol API sync is roadmap only.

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

### Styles (`public/css/`)

| File | Responsibility |
| --- | --- |
| `style.css` | Design tokens, reset, typography, shell, navigation, buttons, forms, dialogs, toasts, utilities. |
| `dashboard.css` | Hero, stats, goal, dashboard panels, responsive dashboard layout. |
| `products.css` | Product cards, filters, simulator, badges, bulk import, product form extras. |
| `screens.css` | Report and settings screens, onboarding, print styles. |
| `guides.css` | Help sheets, glossary, calculators, wizard, live results, breakdowns and warnings. |

### Static assets and tooling

| Path | Responsibility |
| --- | --- |
| `public/index.html` | App shell, meta CSP, manifest/icon links, boot skeleton. |
| `public/manifest.webmanifest` | PWA name, colors, standalone display and four icons (any + maskable). |
| `public/sw.js` | Versioned cache, precache list, navigation fallback and update flow. |
| `public/_headers` | Cloudflare security headers and CSP sent over HTTP. |
| `public/icons/*` | Eye favicon SVG, Apple touch icon, 192/512 any and maskable PNGs. |
| `scripts/serve.mjs` | Zero-dependency static server on port 4173. |
| `scripts/check.mjs` | Syntax-checks every JS file and parses JSON manifests. |
| `scripts/audit.mjs` | Verifies i18n/help/glossary parity, hard-coded strings, unsafe APIs, external URLs, imports, precache and icon dimensions. |
| `scripts/generate-icons.mjs` | Zero-dependency PNG rasterizer for brand icons. |
| `scripts/size.mjs` | Measures initial code transfer, raw/gzip/Brotli. |
| `tests/*.test.js` | `node --test` suites for pure logic, storage/migration, CSV, analytics and actions. |
| `README.md` | Feature, formula, design, audit, icon and deployment documentation. |
| `PROGRESS.md` | Live status, milestone log, rubric scores and unverified items. |
| `MANUAL_QA.md` | Phone checklist for things static checks cannot prove. |
| `wrangler.toml` | Cloudflare Workers static-assets config (`[assets] directory = "./public"`). |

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
8. When precached assets change, bump `VERSION` in `public/sw.js` in the same
   commit.
9. CSS uses the tokens in `style.css`. Do not invent one-off colors, radii,
   shadows or spacing. Money uses tabular numerals.
10. Motion must be disable-able with `prefers-reduced-motion: reduce`.
11. Keep the app usable on a 360 px screen and keyboard-only. Test logic and
    static invariants; record browser-level gaps in `MANUAL_QA.md`.

## Commands

```bash
cd ~/amon-app
npm test            # node --test tests/*.test.js
npm run check       # syntax + JSON checks
npm run audit       # full static audit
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

  [assets]
  directory = "./public"
  ```

- Deploy from the repo root with `npx wrangler deploy`. No Worker script, no
  build command, no secrets.
- Wrangler cannot run on this Android/Termux device because `workerd` has no
  Android arm64 build. Deployment currently happens from a compatible machine
  or CI. Validate statically here; never claim a live deploy was verified.
- The service worker uses relative URLs, so the app can live at a domain root
  or in a static subdirectory as long as all of `public/` is deployed together.
- Hash routes (`#/dashboard`, `#/products`, `#/report`, `#/settings`, later
  `#/glossary`) need no SPA rewrite rule.

## Current product formulas (do not silently change)

- VAT mode converts **only the sale price** to its VAT-exclusive value. Costs,
  commission, shipping, other fees and ads are assumed VAT-exclusive.
- `netPerUnit = (1 - returnRate) * (price - cost - price * commission) - shipping - other - ad`
- Monthly net = `netPerUnit * units`. `units` is a **monthly forecast**, not
  actual sales.
- `dailyLog` is actual units per product per day. Today, daily charts and stock
  cover use the log. Monthly summary and report totals use product `units`.
- Stock cover uses logged units in the last 30 days divided by elapsed days
  since the first logged sale in that window.
- Any formula change needs tests, README updates and a note in `PROGRESS.md`.

## Roadmap

### Phase 1 — shipped

Guided profit dashboard, products, report, settings, bulk import, CSV/JSON,
demo data, undo sale, TR/EN, themes, offline PWA, strict CSP, pure-math tests.

### Phase 2 — future, not now

Secure Trendyol seller API connection (seller ID, API key, API secret),
scheduled order sync, Telegram notifications and automatic profit updates.
Credentials must never be committed or stored in plain text in the app. Design
the security and storage model before writing any code.

### Near-term quality work

The guided-input and premium-UI brief is implemented: help sheets, three
calculators, wizard, glossary, live results and warnings, the eye logomark,
hero/chart polish, states/motion, `scripts/audit.mjs` and `MANUAL_QA.md`.
Next is the manual phone pass. See `PROGRESS.md` for current state and
unverified items.
