# POS UI/UX, performance and backend hardening — change log

Date: 2026-11-26. All work was done in the existing monorepo. No commit, push, redeploy, DB migration or schema change was made. Existing page-access and cloud-backup uncommitted work was preserved.

Decision note: where a requirement needed a schema/API change (persisted tender/change, DB indexes, durable vendor-specific printer transports), I chose a backwards-compatible implementation and recorded the boundary.

## Phase 1 — Audit

- `docs/UIUX_PERFORMANCE_AUDIT.md` — recorded the brief UI/performance problem list before fixes.

## Phase 2 — Shared design system

- `packages/configuration/src/palette.ts` — standalone palette/token constants that break the barrel/preset cycle.
- `packages/configuration/src/tailwind-preset.ts` — one shared Tailwind vocabulary (colors, fonts, 14px body, 4/8/12/16/24/32 spacing, radius, shadows, 44px hit area).
- `packages/configuration/src/index.ts` — re-exports the preset/palette with extensionless imports for Turbopack.
- `packages/configuration/package.json` — exposes `./tailwind-preset` to mobile.
- `packages/ui/src/quantity-stepper.tsx` — accessible shared QuantityStepper with hover/focus/active/disabled/loading/error states.
- `packages/ui/src/overlays-extra.tsx` — BottomSheet wrapper over the existing Sheet/Drawer with safe-area padding.
- `packages/ui/src/index.ts` — exports the new shared components.
- `packages/ui/src/skeleton.tsx` — bare Skeleton now has `aria-hidden`/`aria-busy`.
- `packages/ui/src/primitives.tsx` — EmptyState announces via `role="status"`.
- `packages/ui/src/toast.tsx` — fixed the undefined `hotkey` reference in the toast viewport label.
- `packages/ui/tests/toast.test.tsx` — verifies ToastProvider mounts safely.
- `packages/ui/tests/quantityStepper.test.tsx` — covers stepper min/max, loading, error and hit-area states.
- `apps/web/src/app/globals.css` — wires the shared preset via `@config` and adds themeable chrome aliases.
- `apps/web/src/components/layout/AppLayout.tsx` — replaces hardcoded sidebar/bottom-nav colors with tokens and removes an unused variable.
- `apps/web/src/components/admin/PageAccessMatrix.tsx` — distinct select labels, labelled SVG, de-emphasised unauthorized controls, truncation tooltips.
- `apps/web/src/components/common/PageStates.tsx` — status/busy semantics and consistent spacing.
- `apps/web/src/components/tables/FloorEditor.tsx` — removes a static inline height and adds focus/disabled states.
- `apps/web/src/components/shared/BrandMark.tsx`, `BrandLogo.tsx` — width/aspect moved to CSS variables/classes.
- `apps/web/src/components/settings/ThemeDesignerStudio.tsx`, `ThemeBuilderResponsivePreview.tsx` — documented computed preview styles and added truncation tooltips.

## Phases 3, 5 and 6 — Clean, functional, fast web POS

- `apps/web/src/app/[locale]/(app)/pos/page.tsx` — code-splits the terminal with `next/dynamic`.
- `apps/web/src/components/pos/PosTerminalSkeleton.tsx` — loading skeleton for the split chunk.
- `apps/web/src/components/pos/PosTerminalEnhanced.tsx` — deferred search, barcode handling, checkout/retry, receipt format selection, responsive cart, aria-live totals, memoized callbacks.
- `apps/web/src/components/pos/PosMenuGrid.tsx` — debounced search, category counts, barcode field, 64-item pagination, load-more, empty/error states and `data-pos-search`.
- `apps/web/src/components/pos/PosCartPanel.tsx` — per-line/bill discount validation, held-draft disclosure, checkout slot and `data-pos-pay`.
- `apps/web/src/components/pos/PosCartLine.tsx` — memoized line with discount editor and shared stepper.
- `apps/web/src/components/pos/PosQuantityStepper.tsx` — adapts shared stepper with a local 44px fallback.
- `apps/web/src/components/pos/PosCheckoutPanel.tsx` — cash/card/UPI selection, change display, inline retry and split-bill link.
- `apps/web/src/components/pos/PosPrintActions.tsx` — 58mm/80mm/A4 receipt-format selector.
- `apps/web/src/components/pos/PosMenuItemTile.tsx` — memoized tile using `next/image` with `fill`, `sizes` and lazy loading.
- `apps/web/src/hooks/usePosData.ts` — typed optional `sku`/`barcode` fields for client-side barcode lookup.
- `apps/web/src/lib/pos/catalogSearch.ts` — client-only barcode index and category counts.
- `apps/web/src/lib/pos/checkout.ts` — change calculation and existing payment/receipt request builders.
- `apps/web/tests/pos/catalogSearch.test.ts`, `checkout.test.ts`, `menuGridInteractions.test.tsx` — cover the new POS behavior.
- `apps/web/src/components/pos/e2-pos-business.test.tsx` — updated the stale search placeholder assertion.
- `apps/web/tests/pos/terminal.test.tsx` — updated the stale Radix-sheet teardown assertion.

## Phase 4 — Mobile and desktop

- `apps/mobile/tailwind.config.js` — consumes the shared preset.
- `apps/mobile/src/components/ui.tsx` — default safe area now includes the bottom inset.
- `apps/mobile/src/components/kit.tsx` — 44px stepper targets, safer BottomSheet, image prefetch/resize helpers.
- `apps/mobile/src/components/NumericKeypad.tsx`, `src/lib/numericKeypad.ts` — reusable numeric/decimal keypad and editing rules.
- `apps/mobile/src/app/(app)/pos.tsx` — virtualized menu/cart/search/tables, bottom-sheet cart with sticky total, numeric keypad, memoized rows.
- `apps/mobile/src/app/(app)/menu.tsx`, `kitchen.tsx`, `inventory.tsx`, `tables.tsx`, `staff.tsx`, `customers.tsx`, `notifications.tsx` — FlatList + memoized rows and corrected hook dependencies.
- `apps/mobile/app.json` — Hermes enabled through `expo-build-properties`.
- `apps/mobile/tests/flatlistPerformance.test.ts`, `touchTargets.test.ts`, `numericKeypad.test.ts` — verify the new mobile behavior.
- `apps/desktop/src/shared/channels.ts`, `contract.ts`, `renderer-api.ts` — validated shortcut IPC surface.
- `apps/desktop/src/preload/index.ts`, `main/ipc.ts`, `main/window.ts` — expose shortcuts through preload only, persist window bounds, attach `before-input-event`.
- `apps/desktop/src/main/shortcuts.ts`, `window-bounds.ts` — allowlisted bindings and validated window-state storage.
- `apps/desktop/src/hardware/printer.ts` — explicit 58/80mm silent print options.
- `apps/desktop/src/offline/sync.ts` — immediate flush on reconnect.
- `apps/desktop/src/types/electron.ts`, `types/vitest-shim.d.ts`, `vitest.config.ts` — types/tests for the new desktop behavior.
- `apps/desktop/main.js` — hardened legacy Electron entry point.
- `apps/web/src/components/providers/Providers.tsx`, `src/hooks/useDesktopShortcuts.ts` — renderer handling for F2/F9/Esc/Ctrl+P and offline banner.
- `apps/desktop/tests/shortcuts.test.ts`, `sync-reconnect.test.ts`, `printing.test.ts`, `window-bounds.test.ts` — desktop unit coverage.

## Phase 7 — NestJS backend

- `backend/src/nest/menu/menu.controller.ts` — optional pagination/filters, `X-Total-Count`, cached GET lists, enumerated DTO pipes.
- `backend/src/nest/menu/menu.module.ts` — registers read cache and write invalidation.
- `backend/src/nest/menu/cache-invalidation.interceptor.ts` — invalidates menu/category caches after writes.
- `backend/src/nest/orders/orders.controller.ts` — optional pagination/filters and DTO validation.
- `backend/src/nest/orders/orders.service.ts` — filter/skip/take plus `count()`; create/payment logic untouched.
- `backend/src/nest/common/cache.service.ts` — Redis-backed read-through cache with in-memory fallback.
- `backend/src/nest/common/dto/pagination.ts`, `validators.ts`, `menu.dto.ts`, `order.dto.ts` — backwards-compatible DTOs and parsing helpers.
- `backend/tests/phase7-*.test.ts` — pagination, DTO, cache, invalidation and idempotency coverage.
- `backend/tests/INDEX_REVIEW.md` — records that no schema/index changed and lists recommended future composite indexes.

## Phase 8 — Quality fixes

- `packages/shared/src/locales/en.json`, `ta.json` — added all new POS/checkout/barcode/print locale keys with matching placeholders.
- `apps/web/tests/layout/appLayout.test.tsx` — updated stale chrome class assertions to token-based classes.
- `tests/tests/offline-pos.spec.ts` — strict-null fixes for the root E2E spec.
- `apps/desktop/vitest.config.ts` — removed the temporary preset stub after the circular import was fixed.

## Test checklist and actual results

| Target | Command | Result |
|---|---|---|
| Full typecheck | `corepack yarn typecheck` | PASS |
| Lint | `corepack yarn lint` | PASS — 0 errors, 0 warnings |
| i18n | `corepack yarn i18n:audit` | PASS — 2677 keys |
| Web tests | `corepack yarn workspace @restaurant-pos/web test` | PASS — 88 files / 415 tests |
| Mobile tests | `corepack yarn workspace @restaurant-pos/mobile test` | PASS — 21 files / 88 tests |
| Desktop tests | `corepack yarn workspace @restaurant-pos/desktop test` | PASS — 15 files / 46 tests |
| Backend pure tests | targeted `vitest run` for config/observability/phase7 files | PASS — 10 files / 50 tests |
| Web build | `corepack yarn build:web` | PASS |
| Backend build | `corepack yarn build:backend` | PASS |
| Desktop build | `corepack yarn workspace @restaurant-pos/desktop build` | PASS |
| Live smoke | `http://localhost:3000/en/login`, `/en/pos`, `/en/admin`, `:4000/health`, `/health/ready` | all 200 |

## Not preserved / explicit boundaries

- Tender and change are display-only; no DB field was added, so they are not persisted (shown in the UI).
- Split settlement remains in the existing Tables `SplitBillingPanel`; POS links there instead of duplicating an API.
- No DB schema, migration, index, working API response shape or deployed service was changed.
- USB/Bluetooth/network printer transports remain the existing honest stubs; only native silent printing is real.
- No physical printer, device farm or EAS build was available, so hardware output and app-store builds are not verified.
- Cloud backup/R2/Sentry/Better Stack credentials were not available in this pass; those integrations remain code-ready but not live-verified.
- The admin mobile QR container keeps a white background for scan reliability.
- All changes are uncommitted; no commit or push was made.
