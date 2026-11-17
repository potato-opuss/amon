# Manual QA — phone checklist

Static checks cannot prove layout, focus or PWA behaviour. Run this on a real
phone before calling a release finished. Test at 360 px and 390 px wide, once
in Turkish/dark and once in English/light unless a step says otherwise.

Record the device, browser and date at the bottom. If something fails, note the
screen, language, theme and exact steps.

## 1. Install and first launch

- [ ] Open the HTTPS URL in Safari or Chrome. The page loads with the eye mark,
      then the dashboard; no horizontal scroll.
- [ ] Add to Home Screen / Install. The icon is the eye mark, not a generic
      letter, and the maskable icon is not clipped.
- [ ] Launch from the home screen. There is no browser chrome and the bottom
      nav sits above the home indicator (safe area).
- [ ] With no products, the dashboard empty state shows the eye watermark, a
      short explanation, “Add product” and “Load demo data”.
- [ ] Load demo data. The dashboard fills without a reload.

## 2. First-use wizard

- [ ] Reset the app or clear site data, then reload. The wizard opens once.
- [ ] Step 1 shows the eye mark, three plain-language points and a progress bar.
- [ ] Tap Next through price/cost, fees and returns/volume. Back returns to the
      previous step and keeps what you typed.
- [ ] Type a price and cost. The live preview updates after each keystroke and
      the breakdown bars change length.
- [ ] Skip to compact form closes the wizard and opens the product form.
- [ ] Finish opens the full form with the wizard values already filled in.
      Percent fields show `18`, not `0.18`.
- [ ] Reopen from Settings → “Open the setup wizard”. It works and does not
      loop forever.
- [ ] Rotate the phone or resize the window mid-wizard. Nothing is cut off and
      Next/Back stay reachable.

## 3. Help sheets

- [ ] On a phone, tap `?` next to every product-form field. A bottom sheet
      slides up, labelled with the field name.
- [ ] Every sheet has: what it is, where to find it, example, common mistake,
      and (where relevant) a typical range marked as an example and not
      official.
- [ ] Tap the backdrop or the close button; the sheet closes and focus returns
      to the same `?` button.
- [ ] Press Esc (hardware keyboard) and confirm it closes.
- [ ] Tab / Shift+Tab stay inside the sheet; focus never lands on the form
      behind it.
- [ ] “Open in glossary” closes the sheet and opens the right term, highlighted.
- [ ] Repeat for all settings fields: language, currency, theme, target margin,
      goal, VAT on, VAT rate.
- [ ] On a tablet/desktop width, `?` opens a popover near the field instead of a
      sheet. Tapping outside closes it.
- [ ] Open a sheet, then switch language. The app does not crash; the sheet is
      closed by the re-render.
- [ ] Tap `?` twice quickly. Only one sheet exists.

## 4. Mini calculators

- [ ] Ad cost: spend 500, units 100 → ₺5 per item. Apply writes 5 to the ad
      field and updates the preview.
- [ ] Ad cost with 0 units, empty fields, decimals and a huge number shows a
      friendly sentence, not `NaN`, `Infinity` or a blank box.
- [ ] Return rate: 100 orders, 8 returns → 8%. More returns than orders is
      rejected with a plain explanation.
- [ ] Commission: fee 90 on price 500 → 18%. Fee above price is rejected.
- [ ] Apply each result, then cancel another calculator. Cancelling changes
      nothing.
- [ ] The calculator result is announced by a screen reader (`aria-live`).

## 5. Live result, breakdown and warnings

- [ ] Product form preview: a normal product shows “From every sale you keep
      about …”, the monthly line and the “Where the money goes” bars.
- [ ] Tap the ad calculator and apply a large value. The result sentence turns
      red and says the sale loses money.
- [ ] Zero price shows the “enter a price and cost” message.
- [ ] Price 100, cost 120 → a warning says cost is above price, but Save still
      works.
- [ ] Commission 45% → commission warning. Return rate 60% → return warning.
- [ ] Warnings disappear when the values become sensible and never block
      saving.
- [ ] Product cards show the same plain-language result callout. Long product
      names truncate without breaking the card.

## 6. Dashboard, hero and charts

- [ ] The hero net profit counts up once (not on every tap) and the sparkline
      draws in once.
- [ ] The status chips show tracked products, a loss count (or “Nothing losing
      money”) and today’s units.
- [ ] With a monthly goal set, the hero and goal card progress bars match and
      the percentage is announced correctly.
- [ ] Last 7 / 30 days toggle redraws the chart. Bars have soft gradients,
      faint gridlines, rounded tops and a zero line.
- [ ] Tap a bar. A tooltip shows the date and amount near the bar and hides
      after a moment. Native long-press does not select text.
- [ ] The best-day value label does not overlap the axis or another label.
- [ ] Product bars and the cost donut draw in once. Donut segments have rounded
      ends and no hairline gaps.
- [ ] Screen reader: each chart exposes a text label and the hidden table can be
      navigated.
- [ ] Reduced motion (OS setting) removes draw-in, count-up, skeleton shimmer,
      eye blinking and pupil tracking.

## 7. Empty, loading, error, offline and success states

- [ ] First load shows the branded skeleton briefly; it never flashes a blank
      white screen in dark mode.
- [ ] Products and report empty states are designed, not bare text.
- [ ] Force a render error (temporarily corrupt a local module in a test copy)
      and confirm the friendly error card with a reload action.
- [ ] Turn on airplane mode. A quiet banner says you are offline and that saved
      data still works. Navigation and saved data still work.
- [ ] Reload while offline after one successful online visit. The app opens
      from the service-worker cache.
- [ ] Turn the network back on; the offline banner disappears.
- [ ] Save a product, log a sale and export. Success toasts are readable, tone
      colour matches the icon, the close button is 44 px and they disappear.
- [ ] Block storage for the site. The app warns, keeps working in memory and
      never crashes.

## 8. Skeleton, motion and press feedback

- [ ] Buttons and cards respond to a press with a small, quick movement, not a
      bounce or a long animation.
- [ ] Dialogs, sheets and toasts finish in roughly 150–250 ms.
- [ ] With reduced motion enabled, no transitions or keyframes remain that
      move content (a plain fade is acceptable).
- [ ] No layout shift when the daily chart toggles between 7 and 30 days.

## 9. Logo and brand

- [ ] The eye mark is legible in the header at phone size and in the sidebar on
      desktop.
- [ ] On first load the eye opens; a slow blink happens rarely and does not
      block anything.
- [ ] Move a finger or pointer; the pupil shifts a tiny amount. It never
      becomes a triangle, pyramid or religious symbol.
- [ ] Favicon, Apple touch icon, 192/512 and maskable icons all use the eye.
- [ ] Printed report header shows the eye and “Prepared with Amon”.

## 10. Language, theme and layout

- [ ] Switch TR ↔ EN on every screen. No key names, `undefined`, truncated
      labels or leftover Turkish appear.
- [ ] Switch dark ↔ light. Contrast is comfortable and chart colours remain
      distinguishable.
- [ ] At 360 px, the five bottom-nav items fit, labels ellipsize rather than
      overlap, and the active item is obvious.
- [ ] At 768 px and desktop, the sidebar replaces the bottom nav, the header
      stays compact and content stays within the max width.
- [ ] Long product names, large money values and 1,000-unit numbers do not
      overflow cards.
- [ ] Keyboard only: skip link, visible focus on every control, no trap except
      inside dialogs/sheets.

## 11. Existing data and release

- [ ] Restore an old JSON backup. It loads without migration errors and all
      products, logs and settings are present.
- [ ] Export JSON and CSV; re-import both.
- [ ] Print the report to PDF. No navigation, buttons or toasts appear.
- [ ] Update the app after a service-worker version bump. The update toast or
      reload path works and the cache does not stay stale.

## Sign-off

| Field | Value |
| --- | --- |
| Device / OS | |
| Browser / version | |
| Date | |
| Build commit | |
| Tester | |
| Failures found | |
