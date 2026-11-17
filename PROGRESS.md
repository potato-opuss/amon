# PROGRESS.md

Living project status. Update this after every milestone and before stopping.
`AGENTS.md` holds durable rules and the file map; this file holds state.

## Status

- Phase 1 is complete and deployed from `main` to Cloudflare Workers static
  assets.
- Current phase: guided-input and premium-UI refinement.
- Milestone (b) logo, icon and loading/empty/print brand usage is in progress.
- The help system, calculators and wizard are not built yet.
- Tests at last run: **77 passing** across 10 files (`npm test`).
- `npm run check`: syntax-checks 32 JavaScript files and parses JSON.
- Code size at last measurement: **274.8 KB raw / 75.4 KB gzip / 65.5 KB
  Brotli**, excluding six icons (~48 KB).
- Working tree is expected to be clean after the Step 0 commit.
- No browser is installed on this device. All UI claims are static/CSS/audit
  level until checked on a phone.

## Completed milestones

| Date | Milestone | Notes |
| --- | --- | --- |
| 2026-11-17 | Phase 1 app | Dashboard, products, report, settings, bulk import, demo data, sales undo, PWA, strict CSP, TR/EN. |
| 2026-11-17 | Private repo + Workers deploy fix | Replaced Pages-only config with Workers `[assets] directory = "./public"`; commit `119a7ef`. |
| 2026-11-17 | Step 0 handoff docs | Added `AGENTS.md` and this file. |
| 2026-11-17 | Design tokens and shell | New dark/light tokens, elevation, radii, type scale, five-item bottom nav, sticky compact header, glossary route and data. |
| 2026-11-17 | Eye logo and icons | Original almond-eye mark, lockup, open/blink/pupil life, favicon, 192/512 any and maskable PWA icons, boot/empty/print usage. |

## Current milestone

**Milestone (b) — eye logo and icons.** Replace the trend mark everywhere and
keep the mark legible at 16 px.

## Plan (in order)

1. **Design tokens and layout shell.** Retune dark/light palettes, elevation,
   radii 12/16/24, 8 px spacing, type scale 12/13/15/17/22/32/48, tabular
   money. Add Glossary to mobile bottom nav and desktop sidebar. Sticky compact
   header, safe areas, content max-width.
2. **Eye logo and icons.** Original 64×64 geometric almond eye with iris ring,
   pupil, rising trend tick and highlight. Horizontal lockup + mark-only.
   Header, favicon, PWA any/maskable icons, boot, onboarding, empty states,
   report print. Optional non-blocking open/blink/pupil tracking with reduced
   motion off-switch. Regenerate PNGs with the zero-dependency script.
3. **Help data, sheets and calculators.** `i18n/help.tr.js` and
   `i18n/help.en.js` with title, what, where, example, common mistake and
   optional typical range. Accessible 44 px `?` trigger on every product-form
   and settings input: bottom sheet on mobile, popover on desktop, focus trap,
   Esc, focus return, `aria-labelledby`. Three pure calculators (ad cost per
   unit, return rate, commission %) with tests and friendly edge cases.
   Plain-language live result + visual breakdown + non-blocking suspicious-input
   hints.
4. **Wizard and glossary.** 3–4 step first-use wizard with progress, back/next,
   live preview, skip-to-compact-form, impossible to get stuck. Searchable
   glossary route reachable from nav and every help sheet.
5. **Hero and charts.** Refined glow, count-up, sparkline, goal progress, quiet
   monitored/loss status chip. SVG gradients, faint gridlines, rounded caps,
   one-time draw-in, value labels, touch tooltips, text alternatives.
6. **States and motion.** Designed empty/loading/error/offline/success states
   for every screen; skeletons; press feedback; 150–250 ms ease-out; restyled
   toasts/dialogs; `prefers-reduced-motion` everywhere.
7. **Audit tooling and `MANUAL_QA.md`.** Extend `npm run check` or add
   `scripts/audit.mjs`: i18n/help parity, hard-coded strings, unsafe HTML/JS
   APIs, external URLs, referenced assets, SW precache, icon dimensions.
   Add `node --test` coverage for calculators, help integrity, migration, VAT
   and edge inputs. Write the phone checklist.
8. **Final QA.** Read every changed file; hunt language-switch-with-sheet-open,
   360 px, long names, blocked storage, offline, old saved data, rapid taps and
   keyboard-only bugs. Run everything, update docs, push `main`.

## Decisions locked for the next phase

- Keep Phase 1 formulas: VAT converts only the sale price; costs/fees are
  VAT-exclusive.
- `units` remains a monthly forecast; `dailyLog` remains actual daily sales.
- Turkish default, TRY default, dark default.
- Deployment stays Workers static assets; no Pages settings.
- Help copy lives in dedicated modules, not in `locales/*.js` or views.
- The performance budget is measured as code transfer excluding icons.
- If new persisted data is needed, bump schema and migrate; do not break
  `amon.state`.
- Phase 2 (Trendyol API sync, Telegram, auto profit) is documented only.

## Known issues and risks

- Wrangler/`workerd` cannot run on this Android arm64 device
  (`Unsupported platform: android arm64 LE`). Dry-run deploys are impossible
  here.
- No browser, no DevTools. Focus traps, sheet transitions, chart tooltips,
  print layout, service-worker install/offline, PWA installability, safe-area
  insets and logo animation are unverified at runtime.
- The current 274 KB raw code surface leaves limited headroom under the
  ~150 KB compressed budget; new JS/CSS must stay lean and split into
  precached modules without duplication.
- Existing CSS is large (`style.css` ~1500 lines, `dashboard.css` ~750). New
  work should add focused files or sections rather than inflate these further.
- `check.mjs` does not yet audit i18n parity, unsafe APIs, external URLs or
  asset existence.

## Rubric scores (1–5)

Scored at the end of each milestone. Anything below 4 gets one focused fix
before moving on.

| Milestone | Beginner clarity | Visual hierarchy | Consistency | Polish | Accessibility | Performance |
| --- | --- | --- | --- | --- | --- | --- |
| Phase 1 baseline (historical) | 3 | 4 | 4 | 4 | 4 | 4 |
| Step 0 docs | — | — | — | — | — | — |
| (a) Tokens, shell, glossary | 4 | 4 | 4 | 4 | 4 | 4 |
| (b) Eye logo and icons | 4 | 4 | 4 | 4 | 4 | 4 |

Phase 1 beginner clarity is scored 3 because inputs explain little in place and
there is no help system, wizard or glossary. That is the main thing this phase
fixes.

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
