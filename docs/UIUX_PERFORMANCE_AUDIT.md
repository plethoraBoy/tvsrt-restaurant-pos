# POS UI/UX and performance audit — 2026-11-26

Scope: `apps/web`, `apps/mobile`, `apps/desktop`, `packages/ui`, `packages/configuration`, backend product/order endpoints. Read-only findings; fixes follow phase by phase.

## UI problems

- **No single cross-platform preset** — web is Tailwind 4 CSS-first with CSS variables in `packages/ui/src/styles/tokens.css`; mobile has a classic `tailwind.config.js`; desktop wraps the web app. Tokens are duplicated conceptually rather than generated from one shared source.
- **Missing shared `QuantityStepper`** — web has two private copies (`PosStepper.tsx`, `pos/ui.tsx`), both with sub-44px controls.
- **Toast runtime bug** — `packages/ui/src/toast.tsx` builds its viewport label with undefined `hotkey`; this can throw when the toast provider mounts.
- **Congested POS chrome** — `PosTerminalEnhanced.tsx` header stacks title, sync badge, two count badges and four buttons in one wrapping row; cart action stack uses 28–36px controls; product tiles use 10–11px text with three stacked badges.
- **No empty/loading/error parity** — `EmptyState` lacks `role="status"`; `Skeleton` lacks `aria-hidden`/`aria-busy`; menu fetch failures show a generic box without retry.
- **Inline styles bypass tokens** — static heights/widths in `FloorEditor`, `BrandMark`, `BrandLogo`, admin mobile QR container and several theme-preview components.
- **Accessibility gaps** — three Page Access matrix selects share one `aria-label`; tri-state buttons remain focusable when the user lacks `roles.update`; `<tr onClick>` in shared `DataTable` has no keyboard handling; several truncation sites have no `title`/tooltip.
- **Dark-mode leaks** — sidebar/bottom nav use hardcoded `bg-[#0b0b0f]`/`bg-white/[…]`; admin mobile QR container uses `bg-white`.
- **No POS checkout UI** — payment method, tender/change and split payment live on other screens; POS only places an order.
- **Barcode input absent** — scanner status exists in hardware bridge but no web field/lookup path.

## Performance problems

- **Menu grid renders every product** — `items.map(...)` with no virtualization/pagination; every keystroke re-filters and re-renders all tiles (no debounce/`useDeferredValue`, no `React.memo`).
- **Images bypass `next/image`** — `PosMenuGrid.tsx` and `MenuBrowser.tsx` use `<img>` with an ESLint suppression; no optimizer, resizing or remote allow-list.
- **POS page not code-split** — `pos/page.tsx` statically imports the 809-line terminal; the wrapping `Suspense` does nothing for bundle size.
- **UI bundle carries dead POS twins** — `PosTerminal.tsx`, `CartPanel.tsx` and `MenuBrowser.tsx` are unreferenced legacy duplicates; legacy stepper also lacks a double-submit guard.
- **Backend list endpoints lack pagination/filtering contracts** for products and orders; no product/category cache layer.
- **Toast + small-target fixes are required before desktop/mobile QA** because they affect every screen.

## Decision note

Where a requirement would have needed a schema or breaking API change (for example persisted tender/change fields or payment method storage), I chose a backwards-compatible UI/query implementation and recorded the boundary; no existing feature was removed to satisfy a visual rule.
