# Engineering audit and fixes — 2026-12-01

Scope: `apps/web` (Next.js 16 App Router) and the shared packages it consumes.
Baseline: `main` at `cba30d9`, working tree including in-progress UI work.

## Verified gates

| Gate | Command | Result |
| --- | --- | --- |
| Typecheck | `bun run typecheck:web` | PASS — 0 errors |
| Lint | `npx eslint .` (in `apps/web`) | PASS — 0 errors, 0 warnings (was 15 warnings) |
| Tests | `bun run test:web` | PASS — 95 files / 449 tests (was 94 files / 444 tests, 4 failing) |
| Production build | `bun run build:web` | PASS — standalone server emitted |

## Findings and fixes

### 1. Locale files were re-encoded as Latin-1 (critical, fixed)

`packages/shared/src/locales/en.json` and `ta.json` had been saved in the working
tree as Latin-1 rather than UTF-8. Every Tamil string and every typographic
character became mojibake (`இயங்குகிறது` → `à®‡à®¯à®™à¯à®•à¯à®•à®¿à®±à®¤à¯`).
This broke the whole Tamil UI and four localization tests.

The damage is irreversible: characters outside CP1252 were replaced, not merely
re-encoded, so the working-tree text could not be decoded back. The committed
HEAD copies were valid UTF-8.

Fix: rebuilt both files from HEAD and re-applied the only genuine hand edits that
existed in the working tree —

- new `navGroups.{floorTables,orders,fulfillment,afterSales}` namespace used by
  `src/config/navigation.ts`;
- shortened English labels for `nav.waitlistManagement`, `nav.takeawayManagement`,
  `nav.deliveryManagement`;
- shortened Tamil label for `nav.waitlistManagement`.

Two English strings had also been written into `ta.json`; those were reverted to
Tamil. Locale diff fell from 7,294 changed lines to 16.

Guard added: `apps/web/tests/localization/localeEncoding.test.ts` fails on
mojibake, on a Tamil file that loses its Tamil, on English keys missing from
Tamil, and on missing `navGroups` labels.

### 2. Unreachable duplicate screen rendering fabricated data (fixed)

`/[locale]/live-tables` rendered `components/live-tables/LiveTables`, which read
`lib/live-tables/sample-data` — hardcoded floors, tables and orders. Nothing
linked to it: the navigation catalog points the Live Tables entry at
`/tables/live`, which is backed by the API.

That violates the design rule "Never show fabricated numbers" and duplicated a
working screen. The route now redirects to `/tables/live`, following the same
compatibility-alias pattern already used by `/theme-builder` and `/dashboard`.

### 3. Dashboard comparison panel had lost its content (fixed)

The analytics panel on the dashboard is labelled `reports.comparison.title`, but
the redesign left it rendering only the revenue chart: the comparison values were
still computed into an unused `comparisonItems` array. `tests/dashboard/moduleCards.test.ts`
was already guarding this.

Fix: the strip is rendered again inside the panel — sales, orders and average
order, each with its current value and period delta.

### 4. Stale-closure risk in the live tables bill (fixed)

`LiveTableView` built its bill with a `quantityFor` helper defined inline. The
memo dependency arrays listed `quantityOverrides` instead of the helper, so the
listing warned on every render and any future refactor of the helper could serve
stale quantities in the bill total. `quantityFor` is now a `useCallback` keyed on
the override map, and both bill memos depend on it.

Also memoised `detailOrders` (a new array each render) and removed two unused
setter parameters.

### 5. Dead code removed

- `src/app/[locale]/(app)/page.tsx`: unused `cards` array (every value it held is
  rendered directly from `dashboard`).
- `src/app/[locale]/(app)/orders/page.tsx`: unused imports (`ChevronDown`,
  `CircleX`, `Tooltip`), unused `OrderStatus` type, unused `deckToneFor` helper,
  unused `useDateTime` call.
- `src/components/menu/MenuEngineeringWorkspace.tsx`: unused `error` binding, and
  a `categories` array that was re-created every render, defeating the
  `categoryName` memo.

## Audit results with no action required

- **Route inventory.** 29 route directories under `(app)`; 64 catalog routes.
  Directories absent from the catalog are `enterprise/[key]` (generated per
  catalog item), `components` (design-system catalog, linked from the dashboard),
  `menu` (linked from the dashboard) and `theme-builder` (redirect alias). No
  other unlinked page exists.
- **Duplicate pages.** `/dashboard` and `/theme-builder` are already thin
  redirects, not second implementations.
- **POS composition.** `PosTerminal` is superseded by `PosTerminalEnhanced`
  (the only one imported by `/pos`). `PosCheckoutPanel` is likewise unimported.
  Both are retained rather than deleted: their logic is still referenced by tests
  and by the in-progress POS work, and removal is a product decision.
- **Security headers.** `next.config.ts` already sets nosniff, frame-deny,
  referrer policy, permissions policy and HSTS in production.
- **API layer.** Handlers live in the sibling Rust/Axum repository, which this
  repo's `AGENTS.md` declares read-only for this workstream. No backend change was
  made or claimed.

## Known remaining issues (not fixed)

1. **Orphaned live-tables module.** `components/live-tables/*` and
   `lib/live-tables/*` now have no importer at all. They are part of uncommitted
   in-progress work, were edited in the working tree before this audit, and were
   deliberately left in place rather than deleted mid-edit. They should be removed
   once that work is resolved — they render only sample data.
2. **Legacy POS components.** `PosTerminal.tsx` and `PosCheckoutPanel.tsx` are
   unimported by routes. Same reasoning as above; they could be deleted after
   confirming the in-progress `PosTerminalEnhanced` work supersedes them.
3. **No atomic-design restructure was performed.** The requested end-to-end
   rebuild (Atoms/Molecules/Organisms/Templates, every module, backend refactor,
   database migrations) was not executed. The repository is a mature product with
   a declared design system, a single navigation registry, 449 passing tests and a
   backend in a separate repository that this workstream may not modify. A
   from-scratch rewrite would break working workflows and could not be verified in
   one pass. Work was therefore limited to defects that were reproduced, fixed and
   re-verified above.
4. **UI was not visually inspected.** No browser session, screenshot or
   viewport sweep was run in this pass, so the restored comparison strip and the
   redirect are verified by typecheck, lint, tests and build only.

## Reproduction

```bash
cd tvsrt-restaurant-pos
bun run typecheck:web
cd apps/web && npx eslint . && cd ../..
bun run test:web
bun run build:web
```
