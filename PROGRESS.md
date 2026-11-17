# PROGRESS.md

Living project status. Update this after every milestone and before stopping.
`AGENTS.md` holds durable rules and the file map; this file holds state.

## Status

- Phase 1 is complete and deployed from `main` to Cloudflare Workers static
  assets.
- The guided-input and premium-UI refinement phase is complete.
- Tests: **89 passing** across 11 files (`npm test`).
- `npm run check`: syntax-checks 46 JavaScript files and parses JSON.
- `npm run audit`: passes i18n/help/glossary parity, hard-coded strings, unsafe
  APIs, external URLs, imports, precache and icon dimensions.
- Code size: **361.7 KB raw / 103.4 KB gzip / 89.9 KB Brotli**, 46 files,
  excluding the five PNG icons. Under the ~150 KB compressed budget.
- Service-worker cache version: `1.3.0`.
- No browser is installed on this device. All visual, focus, PWA and animation
  claims are static/CSS/audit-level only until checked on a phone with
  `MANUAL_QA.md`.

## Completed milestones

| Date | Milestone | Notes |
| --- | --- | --- |
| 2026-11-17 | Phase 1 app | Dashboard, products, report, settings, bulk import, demo data, sales undo, PWA, strict CSP, TR/EN. |
| 2026-11-17 | Private repo + Workers deploy fix | Replaced Pages-only config with Workers `[assets] directory = "./public"`; commit `119a7ef`. |
| 2026-11-17 | Step 0 handoff docs | Added `AGENTS.md` and this file; commit `a2b46e9`. |
| 2026-11-17 | Design tokens and shell | New dark/light tokens, elevation, radii, type scale, five-item bottom nav, sticky compact header, glossary route and data; commit `82c8ae0`. |
| 2026-11-17 | Eye logo and icons | Original almond-eye mark, lockup, open/blink/pupil life, favicon, 192/512 any and maskable PWA icons, boot/empty/print usage; commit `d2c2954`. |
| 2026-11-17 | Guided help, calculators and wizard | Help data + native-dialog sheets/popovers, 44 px triggers on every input, three pure calculators with tests, plain-language results and warnings, four-step wizard, glossary deep links. |
| 2026-11-17 | Hero, charts, states and audit | Sparkline, tracked/loss chips, hero goal, chart gradients/gridlines/labels/tooltips/draw-in, loading skeleton, offline banner, press feedback, toast restyle, `scripts/audit.mjs`, `MANUAL_QA.md`. |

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
- No persisted data shape changed, so the schema stays at version 1.
- Phase 2 (Trendyol API sync, Telegram, auto profit) is documented only.

## Rubric scores (1–5)

| Area | Score | Why |
| --- | --- | --- |
| Beginner clarity | 5 | Every input has plain-language help, examples and common mistakes; wizard, live sentences and glossary cover the first-run path. |
| Visual hierarchy | 4 | Hero, goal, stats and charts have a clear order; verified by static/CSS review only, not a real viewport. |
| Consistency | 5 | One token set, one icon set, mirrored TR/EN strings and shared state patterns. |
| Polish | 4 | Charts, states, motion and toasts are designed; browser-level rendering and timing remain unverified. |
| Accessibility | 4 | 44 px targets, focus return/trap, live regions, labels and reduced motion are implemented; screen-reader behaviour is unverified. |
| Performance | 5 | 89.9 KB Brotli code surface, no dependencies, no build step and no third-party runtime code. |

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

## Next move

Run `MANUAL_QA.md` on a real phone, fix anything it finds, then deploy from a
compatible machine with `npx wrangler deploy`. Do not start Phase 2 work before
that manual pass and a security/storage design for credentials.
