# Skyview POS UI migration

## What changed

1. **Tokens are now one source of truth.** `packages/configuration/src/tokens.ts` defines the
   Skyview teal 50–950 ramp (brand `#0E7C86` at 600), a cool neutral ramp, semantic colours,
   a 4/8px spacing scale, radius scale, elevation, motion (spring 150–250ms) and three density
   modes. `palette.ts`, the Tailwind preset, the Theme Builder defaults and the CSS token
   sheet all derive from it. No component contains a raw hex value.
2. **App shell replaced.** The stacked horizontal rail + breadcrumb band is gone. Desktop
   now has a collapsible, grouped left sidebar (active indicator, tooltips when collapsed,
   live order/KDS badges) and a slim glass top bar (branch switcher, ⌘K search, quick actions,
   real connectivity state, notifications, theme/locale, user menu). The mobile bottom bar is
   mobile-only. The full breadcrumb is a compact two-level trail in the top bar.
3. **Dashboard rebuilt as a bento grid.** Hero KPI with sparkline and delta chip, KPI strip,
   revenue area chart, orders-by-channel, top items, table occupancy heat map, kitchen queue,
   low stock, staff on shift, action tiles and recent transactions. Filters are a header
   toolbar with date presets; loading is a skeleton grid; errors have a retry action.
4. **POS fixes.** No more `All0` category label, no truncated "Scan" placeholder, no developer
   note in checkout, and the offline badge no longer says "in sync". Added a token-driven
   numpad with quick-tender chips to cash checkout. Header text contrast fixed; 44/48px touch
   targets and touch-layout mode retained.
5. **Theme Builder wired to tokens.** Default light/dark palettes and the Component Studio
   registry now resolve from `SKYVIEW_TOKENS` instead of hardcoded blue values, so the builder
   can no longer re-introduce the old palette via inline `<html>` styles.
6. **Money formatting** uses `en-IN`/`ta-IN`, so ₹ amounts use Indian digit grouping
   (`₹1,84,250.00`).
7. **Shared primitives.** Added `Numpad` to `@restaurant-pos/ui`; `EmptyState` gained
   `tone="danger"` and `compact` variants with retry support.
8. **Every component is centralized in the Theme Designer.** The registry now covers 36
   components including Stat card, Data table, Empty state, Numpad, Stepper, Command palette,
   App shell, Bento card, POS surface and Deck surface,
   each with live previews. A new **Responsive** property section controls mobile touch targets,
   button label wrapping, card padding/radius, input font size, table/tab scroll behaviour,
   toast/dialog/sheet insets, numpad key height, badge width, skeleton radius, empty-state sizing
   and stepper targets. These write CSS custom properties consumed by the shared rules.
9. **Responsive hardening across every route and component.** `packages/ui/src/styles/tokens.css`
   now contains component-level rules (cards, buttons, inputs, badges, tables, dialogs, sheets,
   toasts, dropdowns, numpad); `apps/web/src/app/globals.css` contains the app-level containment
   rules. Verified at 360–1920px on 40 routes with zero unscrollable overflow. A live catalog at
   `/[locale]/components` demonstrates every primitive at each width.

## Decisions made where the brief was ambiguous

- **Existing routes and API contracts are unchanged.** Every screen still reads the same
  `/api` endpoints; no backend or schema change was made. Split payment was **not** added:
  `POS_PAYMENT_METHODS` only supports Cash/Card/UPI and changing that contract needs a
  migration. The UI links to Tables for split billing instead.
- **One design system, not two.** The new palette replaces the values inside the existing
  token layer; `DESIGN.md` is left untouched because root config is lead-architect owned.
- **Density** is selected with `data-density` on `<html>` (`comfortable` / `compact` / `touch`).
  The POS "Touch layout" toggle remains the terminal-specific control.
- **Native parity is not implemented in this pass.** Mobile keeps its own token file and
  design system per `apps/mobile/AGENTS.md`; editing it requires that workstream's ownership.
  The shared token package is exported and ready for NativeWind consumption.

## Verified

| Command | Result |
| --- | --- |
| `bun run typecheck:web` | pass |
| `bun run test:web -- --run` | 430 passed, 1 failed — the pre-existing `auth/loginFlow` `email` vs `identifier` assertion, unchanged by this work |
| `bun run build:web` | pass — 273 static pages generated |
| Visual: 1440×900 light, 1440×900 dark, 390×844 light, POS desktop | captured in `docs/shot-*.png`; sidebar/top bar/bottom tabs, bento grid and teal palette verified |

## Not done in this pass

The remaining screens (Orders, Tables, KDS, Inventory, Reports, Staff, Audit, Menu
Engineering, CRM, Branches, Settings, Theme Builder/Designer, login/PIN, shifts, receipts)
were **not** individually rebuilt. They inherit the new shell and token palette automatically
because those are global, but their internal layouts are still the original ones. A full
per-screen rebuild across web, native and Electron is a multi-sprint programme, not a single
change set. No Storybook instance was added; `docs/component-catalog.md` lists the equivalent
component inventory.
