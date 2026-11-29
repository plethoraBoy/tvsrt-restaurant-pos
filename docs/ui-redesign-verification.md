# UI redesign verification

Recorded 2026-11-29. Commands were run from the repo root with Bun 1.4.5.

| Check | Command | Result |
| --- | --- | --- |
| Types | `bun run typecheck:web` | pass (exit 0) |
| Tests | `bun run test:web -- --run` | 430 passed, 1 failed |
| Production build | `bun run build:web` | pass; 273 static pages; standalone server emitted |
| Shared UI types | `bun run --filter @restaurant-pos/ui typecheck` | pre-existing failure in `button.tsx` (`process` not typed) — unrelated to this change |
| Light desktop, 1440×900 | Playwright screenshot | `docs/shot-dashboard-light.png` — grouped sidebar, slim top bar, bento dashboard, Indian currency grouping |
| Dark desktop, 1440×900 | Playwright screenshot | `docs/shot-dashboard-dark.png` — full dark palette, no low-contrast text |
| Mobile, 390×844 | Playwright screenshot | `docs/shot-dashboard-mobile.png` — sidebar hidden, bottom tabs present, no horizontal overflow |
| POS desktop, 1440×900 | Playwright screenshot | `docs/shot-pos.png` — legible header, 3-pane layout, numpad with quick tender |

## Responsive sweep (all pages, all components)

A scripted sweep opened **40 routes** at **360, 390, 430, 768, 1024, 1280 and 1920px**
(280 viewport checks). For each element extending past the viewport, ancestors were checked
for a horizontal scroll container; anything not scroll-contained was counted as a failure.
Result: **0 failures** after the fixes. The same sweep in dark mode passed at 390 and 1280px.

Fixes that made the sweep pass:

- Unbounded flex/grid children now get `min-width: 0` (`apps/web/src/app/globals.css`).
- Every table parent now scrolls horizontally via `:has(> table)`.
- Tab strips, segmented controls and deck action groups wrap or scroll.
- Top bar controls collapse to 36px icons below 900px; the user avatar always fits.
- Shared component rules added to `packages/ui/src/styles/tokens.css`: cards, buttons, inputs,
  badges, dialogs, sheets, toasts, dropdowns, numpad and tables cannot widen their container;
  inputs use 16px on mobile to avoid iOS zoom; buttons wrap long labels.
- A live component catalog at `/[locale]/components` renders every primitive. It was verified
  at all seven widths with **0 overflow and 0 clipped labels**; screenshots:
  `docs/shot-components-390.png`, `docs/shot-components-1280.png`.

## Centralised design system + POS redesign

- Theme Designer registry now has **36 components**, including the app shell, bento card, POS
  surface and Deck surface (legacy admin panels/ledger tables). Every registered component
  exposes properties that write CSS custom properties to `<html>` via `applyComponentOverrides`,
  so the controls apply globally, not just in the preview.
- Override smoke tests: setting `--sv-sidebar-bg`, `--deck-panel-bg` and `--deck-table-header-bg`
  on `<html>` changed the live sidebar from white to red, an admin panel from white to red and
  its table header from neutral to green, confirming end-to-end designer control.
- POS terminal workspace: setup strip, product floor and sticky order panel on wide desktop;
  below 1280px the order panel moves into a bottom sheet with a sticky pay bar so the product
  floor keeps full width. Verified with mocked menu data at 390, 768, 1024, 1280 and 1920px —
  zero overflow; product floor widths 364 / 478 / 734 / 598 / 1238px. Screenshots:
  `docs/shot-pos-redesign-390.png`, `docs/shot-pos-redesign-1280.png`.

## Unresolved

- `tests/auth/loginFlow.test.tsx` expects `email` in the login payload; the app sends
  `identifier`. This was already failing before the redesign and is a stale test/contract
  mismatch, not a regression.
- Screenshots use mocked `/api` responses because the sibling `tvsrt-backend` repository is
  not present on this machine and the default Render API is unreachable from the browser.
  Sign-in with real credentials could not be exercised; a super-admin user was injected via
  `localStorage` for visual checks only.
- Live socket proxy errors (`ECONNABORTED` to the Render gateway) are environmental.
- The following routes were confirmed to load (HTTP 200) during the walk: `/en`, `/en/pos`,
  `/en/orders`, `/en/kitchen`, `/en/tables`, `/en/tables/live`, `/en/inventory`, `/en/analytics`,
  `/en/theme-designer`, `/en/reservations`, `/en/enterprise/branch-dashboard`.
- An existing locale issue surfaced on `/en/inventory`: `inventory.fields.stock` contains ICU
  placeholders but is rendered without values. Not introduced by this change; left for the
  inventory workstream.
