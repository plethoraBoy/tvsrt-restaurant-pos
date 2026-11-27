# Native Mobile POS Architecture Audit

Date: 2026-11-26  
Phase: 0/1 audit and implementation plan — updated for the autonomous full rebuild  
Scope: `restaurant-pos/apps/mobile`, with `apps/web`, `backend`, and `packages/*` used as functional contract references.

## Execution mode

- This run is fully autonomous: no approval gates.
- Work is on `feat/native-pos-rebuild`; `main` is not modified.
- This document is the durable architecture and feature-contract record.
- No backend schema changes are proposed.
- No new runtime dependencies are proposed.

## 1. Baseline

### Repository and runtime

- Monorepo root: `restaurant-pos/`, Yarn 4.18.1, Node `>=22.13.0`.
- Workspaces: `apps/*`, `packages/*`, `backend`, `tests`.
- Target app: `restaurant-pos/apps/mobile` — Expo SDK 58, React Native 0.88.1, React 19.3.0, Expo Router 58, NativeWind 4.2.7, Tailwind 3.4.19.
- Root marketing website (`theskyview_website/`, root `app/`) remains out of scope.

### Installed mobile packages — VERIFIED

| Package | Version |
|---|---:|
| `expo` | `~58.0.26` |
| `react-native` | `0.88.1` |
| `expo-router` | `~58.0.32` |
| `nativewind` | `4.2.7` |
| `tailwindcss` | `^3.4.19` |
| `react-native-reanimated` | `4.7.1` |
| `react-native-gesture-handler` | `~3.3.0` |
| `@shopify/flash-list` | `2.3.2` |
| `@tanstack/react-query` | `^5.108.2` |
| `zustand` | `^5.1.0` |
| `expo-secure-store` | `~58.0.3` |
| `expo-haptics` | `~58.0.8` |
| `expo-camera` | `~58.0.14` |
| `@gorhom/bottom-sheet` | `^5.2.14` |
| `expo-sqlite` | `~58.0.18` |
| MMKV | not installed |

### Recorded checks — VERIFIED

| Check | Command | Result |
|---|---|---|
| Mobile types | `corepack yarn workspace @restaurant-pos/mobile typecheck` | PASS |
| Mobile lint | `corepack yarn workspace @restaurant-pos/mobile lint` | PASS |
| Mobile tests | `corepack yarn workspace @restaurant-pos/mobile test` | 27 files / 167 tests passed |
| expo-doctor | `corepack yarn workspace @restaurant-pos/mobile doctor` | PASS — 20/20 checks |
| Metro bundle export | `corepack yarn workspace @restaurant-pos/mobile build` | PASS — Android Hermes bundle ~6.6MB |
| Android build | `corepack yarn build:apk` with `MOBILE_APK_TEMP_ROOT=C:\s`, `MOBILE_APK_ARCHS=arm64-v8a` | BUILD SUCCESSFUL; APK 42,998,469 bytes |
| Web baseline | Recorded in `docs/architecture-audit.md`, `docs/PHASE7_VERIFICATION.md` | typecheck PASS; build PASS; 2 known pre-existing test failures |
| Backend baseline | Recorded in `docs/PHASE_IMPLEMENTATION_STATUS.md` | typecheck PASS; pure/config tests PASS |

Device observations from an earlier session are historical only. This autonomous
run does not use a connected device; all hardware-dependent items are NOT VERIFIED.

### Not verified in the audit phase

- NOT VERIFIED — native render tests, React Native Testing Library, or native e2e. Mobile tests are Node-source/pure-mapper tests.
- NOT VERIFIED — performance profiling on real devices.
- NOT VERIFIED — all small/large phone and tablet viewport sizes.
- NOT VERIFIED — physical printer output; mobile printing is intentionally “Print via desktop”.
- BLOCKED — Android emulator here has no hardware acceleration; physical USB device is the QA target.

### Device observation on the top blank space

- `536178a` mounted `SafeAreaProvider`.
- `f5d1aa8` clamped unsafe insets via `src/lib/safeArea.ts`.
- VERIFIED — Connect and PIN screens now start near the top: first text at about `y=151px` instead of `y=500px`.
- NOT FIXED — POS shell still shows a large top band. `uiautomator` showed header nodes around `y=491px`, consistent with the old unclamped inset behavior. This is a Phase 2 defect to fix and verify.

## 2. Project architecture

### Web — functional reference

- Next.js 16.4.6 App Router, React 19.3.0, next-intl.
- Business data is fetched client-side with TanStack Query and axios `@/lib/api`.
- Navigation is generated from `packages/shared/src/enterpriseCatalog.ts` — 166 catalog entries, 13 sections — and mapped by `apps/web/src/config/navigation.ts` into `AppLayout.tsx`.
- Backend is authoritative: Nest modules behind global `/api`, Postgres Prisma schema at `backend/prisma/schema.prisma`.
- Realtime is Socket.IO, not Supabase. Web uses `io("/")`, rooms `join:branch` and `join:kitchen`, events `order:new`, `order:updated`, `ticket:updated`, `item:updated`.

### Mobile — current state

The mobile app is native Expo/React Native, not a WebView. However, it contains parallel systems:

| Concern | New path | Legacy path |
|---|---|---|
| Auth/session | `useSessionStore`, `/connect`, `/login`, PIN login | `AuthProvider`, `AccessProvider`, `/sign-in`, `/access-denied` |
| API | `src/lib/api/client.ts` with pairing headers | `src/lib/api.ts` without pairing headers |
| Offline | SQLite `src/features/offline/` | Zustand `src/stores/offline.ts` + `SyncProvider` |
| UI | `src/components/design-system/` | `ui.tsx`, `kit.tsx`, `designSystem.tsx` |
| Stores | `src/store/` | `src/stores/` |

This duplication is the main architectural risk. Convergence should happen without deleting working legacy routes until their replacements are verified.

## 3. Web feature inventory

| Area | Web route(s) | Representative endpoints | Notes |
|---|---|---|---|
| Dashboard | `/` | `GET /reports/dashboard`, `/reports/sales`, `/branches`, `/categories`, `/kitchen/tickets` | Sales overview, previous-period comparison, custom sections, 15-second kitchen polling. |
| POS terminal | `/pos` | `GET /categories`, `/menu-items`, `/floors`, `/customers`, `/payments/tax-configs`; `POST /orders` | Menu browse, variants/add-ons, notes, table/customer setup, held drafts, cart, checkout. |
| Cart/business logic | `store/cartStore.ts`, `pos-core`, `business-logic` | Local + Zod validation | Integer minor units, largest-remainder allocation, server-authoritative pricing/tax. |
| Orders | `/orders` | `GET /orders`, `GET /orders/:id`, `PATCH /orders/:id/status`, `POST /orders` | Status tracking, payment dialog, refunds, filters. |
| Tables | `/tables`, `/tables/live` | `/floors`, `/floors/tables`, `/orders/by-tables`, link/transfer/unlink, merge/unmerge | Floor editor, live state, merge groups, occupied/reserved/cleaning. |
| Split bills | `/tables` panel | `GET/POST /orders/:id/splits`, `POST /orders/:id/splits/:splitId/settle` | EQUAL/PERCENTAGE/CUSTOM, 2–20 splits, largest-remainder allocation. |
| Kitchen | `/kitchen`, `/stations` | `GET /kitchen/tickets`, `PATCH /kitchen/tickets/:id`, `/kitchen/stations` | Station filter, delayed/critical thresholds, audio, realtime updates. |
| Menu management | `/menu` | `/categories`, `/menu-items`, variants, add-ons, schedules, branch prices, CSV | Full CRUD, validation, image upload, Tamil names. |
| Customers | `/customers`, `/loyalty` | `/customers`, `/customers/:id/loyalty`, `/loyalty/config`, `/customers/feedback` | Create/search, loyalty earn/redeem, feedback. |
| Inventory | `/inventory`, `/purchase-orders`, `/recipes`, `/waste` | `/ingredients*`, `/batches`, `/purchase-orders`, `/recipes`, `/waste` | Stock, suppliers, PO receive, batches/expiry, recipes/costing, wastage. |
| Payments | POS, `/orders`, `/refunds`, `/discounts`, `/taxes` | `POST /payments`, `/payments/refund`, `/payments/discounts`, `/payments/tax-configs` | UUID `Idempotency-Key`; no live PSP adapter in backend. |
| Invoices/receipts | `/invoices` | `/invoices/:id/pdf`, `/receipt`, `/share/whatsapp` | A4, 58mm, 80mm, Tamil font, thermal ESC/POS text. |
| Reports | `/reports`, `/analytics` | `/reports/dashboard`, `/sales`, `/sales/paged`, `/inventory`, `/staff`, `/summary`, `/analytics` | Date/branch/category filters, CSV/XLSX/PDF export, comparison deltas. |
| Staff/shifts | `/staff`, `/shifts` | `/users`, `/users/attendance`, `/users/shifts` | Staff CRUD, attendance clock-in/out, cash-up shifts. |
| Settings | `/settings`, `/business-settings`, `/branches` | `/settings`, `/settings/:key`, `/branches`, `/settings/theme-config` | Theme designer, scoped config, branches, business settings. |
| Admin/RBAC | `/admin`, `/audit`, `/automation`, `/integrations` | `/roles`, `/permissions`, `/page-access`, `/audit`, `/automation/*`, `/integrations/*` | Page access matrix, audit log, safe automation actions, integration secrets by env ref. |
| Mobile admin | `/admin/mobile`, `/admin/mobile-server` | `/api/mobile/config`, desktop `getLanInfo()` | LAN IP, pairing QR, APK download, desktop bridge status. |

## 4. Mobile feature inventory

| Screen/feature | Current implementation | APIs used | Gaps |
|---|---|---|---|
| Connect/Pair | Native QR + manual URL, secure storage, auto-reconnect | `/auth/me` probe, pairing token header | Pairing token blank on this PC; cleartext globally enabled. |
| PIN Login | Native keypad, recent users, typed errors | `POST /auth/pin-login` | No mobile endpoint to set/reset `pinHash`. |
| Sell | Native FlashList grid, category chips, search, barcode SKU, responsive columns, cart sheet/panel | `/menu-items?updatedSince`, `/categories` | Empty state reflects empty production catalog; product variants/add-ons detail flow limited. |
| Cart/Checkout | Cart sheet, qty changes, discounts, cash/CARD/UPI, change, idempotency, offline queue | `POST /orders`, `POST /payments` | `handlePay()` lacks early `if (busy) return`; hard-coded `walk-in` customer. |
| Orders | FlashList, filters, detail sheet, refund | `/orders`, `/orders/:id`, `/payments/refund` | No split settlement, limited status updates. |
| Products/Stock | Items + ingredient stock + barcode | `/menu-items`, `/ingredients/inventory` | Read-only; no stock adjustments or full menu CRUD. |
| Reports | Dashboard/sales bars, shift summary | `/reports/dashboard`, `/reports/sales` | No date filters, exports, inventory/staff reports. |
| Shift | Open/close shift with cash count | `/users/shifts` | Role-gated; no attendance clock-in/out. |
| Settings | Server connection, theme, language, permissions, sign out | Local + probe | Printer is explicit `Placeholder`; no business settings, tax config, branch selector. |
| Legacy screens | `menu`, `kitchen`, `inventory`, `tables`, `staff`, `customers`, `notifications` | Legacy API hooks | Coexist with new shell; not in new tab set; need deliberate migration/removal decision. |

## 5. Web to mobile comparison

| Web feature | Mobile status | Decision |
|---|---|---|
| Dashboard sales overview / comparisons | Partial — Reports has today’s sales/top items | Add full dashboard only if justified; prioritize POS workflows first. |
| POS product browse, search, categories | Implemented in Sell | Keep; refine variant/add-on detail. |
| Cart qty, discounts, notes, taxes | Partial — qty, bill/line discount, integer totals | Reuse shared calculation functions; add notes and richer modifiers. |
| Table selection / transfer / merge | Missing in redesigned shell | Add using existing `/floors`, `/orders/:id/...` endpoints. |
| Order status tracking | Partial — list/detail/refund | Add status updates with `orders.update`. |
| Split bills | Missing | Backend supports it; add only after core POS is stable. |
| Kitchen board/stations | Missing in new shell | Backend + web support it; Phase 6 candidate. |
| Customers create/search/history | Missing in new shell | Add basic list/create/link-to-cart. |
| Inventory movements/batches/POs | Partial — stock levels only | Add low-stock alerts first; full inventory management later. |
| Payments cash/CARD/UPI | Implemented | Preserve idempotency; no simulated success. |
| Receipt preview/print | Missing; desktop-only placeholder | Keep honest “Print via desktop”; optionally show server receipt text. |
| Reports/date filters/exports | Partial | Extend after core sell/order flows. |
| Settings/tax/printer/users/permissions | Partial | Add only supported settings; never invent printer hardware. |
| Realtime | Missing in mobile | Backend Socket.IO events exist; add in Phase 6. |
| Offline sales | Implemented with SQLite queue | Converge with legacy queue; add conflict-resolution UI. |
| Server-side POS drafts | Missing | Endpoint exists; current local queue is authoritative for mobile. |

## 6. API mapping — contracts to preserve

| Domain | Endpoints | Mobile usage | Preservation notes |
|---|---|---|---|
| Auth | `POST /auth/login`, `/auth/pin-login`, `/auth/refresh`, `/auth/logout`, `GET /auth/me` | PIN login + refresh | Token rotation; only definitive 401 clears session. |
| Pairing | `X-Pairing-Token` on every `/api` request | New client only | `pairing.invalid` is final; legacy client must be retired from paired flows. |
| Catalog | `GET /categories?updatedSince`, `GET /menu-items?updatedSince` | Sell/products | Tax configs filter on `updatedAt` but strip it from response — client watermark needed. |
| Orders | `GET /orders`, `POST /orders`, `PATCH /orders/:id/status`, cancel, link/transfer/unlink, splits | Sell/checkout/orders | `clientId` + `Idempotency-Key`; server recomputes prices/tax/stock. |
| Payments | `POST /payments`, `POST /payments/refund`, `/payments/tax-configs` | Checkout/refunds | UUID key required; `SUCCESS` status; refunds are separate rows. |
| Tables | `/floors`, `/floors/tables`, merge/unmerge, `/orders/by-tables` | Not in new shell | Needed for table management. |
| Kitchen | `/kitchen/tickets`, `PATCH /kitchen/tickets/:id`, `/kitchen/stations` | Not in new shell | Needed for KDS. |
| Inventory | `/ingredients/inventory`, adjust/set, batches, POs | Products stock only | Stock mutations need `inventory.manage`. |
| Reports | `/reports/dashboard`, `/sales`, `/summary`, `/inventory`, `/staff`, exports | Reports/Shift | Date filters not yet native. |
| Invoices/receipts | `/invoices/:id/pdf`, `/receipt`, `/share/whatsapp` | Not used | Backend supports A4/58mm/80mm/Tamil. |
| Realtime | `order:new`, `order:updated`, `ticket:updated`, `item:updated` | Not used | Socket.IO rooms `branch:*`, `kitchen:*`. |
| Health | `GET /health`, `GET /health/ready` | Probe uses reachable `/auth/me` instead | Do not probe `/health` through port 3000 proxy. |

Do not invent: live PSP authorization/capture, mobile PIN provisioning, payment webhooks, or printer hardware. Backend payment adapter is disabled and throws `IntegrationNotConfiguredError`.

## 7. Navigation mapping

### Web

Generated 13-section catalog to `navigation.ts` to `AppLayout.tsx`. Flat items with hash deep links. Quick actions and mobile bottom nav exist.

### Mobile

Current custom shell tabs:

- Sell (`orders.create`)
- Orders (`orders.view`)
- Products (`menu.view`)
- Reports (`reports.view`)
- Shift (`staff.view`)
- Settings (`settings.view`)

Issues:

1. `guard.ts` `APP_ROUTES` omits `/products` and `/shift`.
2. Active tab is local `useState`, not URL-synced.
3. Two auth route families remain: `/login` and `/sign-in`.
4. Android back is split between native `MainActivity.invokeDefaultOnBackPressed()` and `predictiveBackGestureEnabled: false`.
5. No stack navigation for detail workflows; checkout is a local stage inside Sell.

Phase 3 should move to a URL-synced navigator with stack routes for product detail, order detail, checkout, and settings sub-pages.

## 8. State management analysis

### Web

- Six Zustand stores: cart, auth, navigation, theme, themeBuilder, posLayout.
- Query key factories exist; earlier whole-cache invalidations were reduced.
- Socket subscriptions invalidate targeted queries.
- Cart idempotency key rotates on cart mutation.

### Mobile

- Server state is correctly in TanStack Query; no server lists duplicated into Zustand.
- `useSessionStore` holds connection/session/user grants in Secure Store.
- `useCartStore` holds the order draft and idempotency key.
- `useSellUiStore` holds sheet/discount/totals UI state.
- SQLite queue in `src/features/offline/` holds order/payment rows with `UNIQUE clientId`.
- Legacy offline store and `SyncProvider` still exist.

### Verdict on new dependencies

No new dependency is needed for Phase 2–6. Zustand and TanStack Query are already justified and installed. Do not add MMKV, Dexie, Supabase, or socket libraries without explicit approval.

## 9. Business logic locations — reuse, do not reimplement

| Concern | Source |
|---|---|
| Minor-unit conversion | `packages/business-logic/src/money.ts` |
| Allocation by weights | `packages/business-logic/src/money.ts` (`allocateByWeights`) |
| Tax calculation | `packages/business-logic/src/tax.ts` |
| Order totals/discounts | `packages/business-logic/src/order.ts` |
| Draft/idempotency | `packages/pos-core/src/order.ts` |
| Validation schemas | `packages/validation/src/index.ts` |
| Backend money/HALF_UP | `backend/src/nest/common/money.ts` |
| Backend idempotency | `backend/src/nest/common/idempotency.service.ts` |
| Splits | `backend/src/nest/orders/split-allocation.ts` |
| Inventory consumption | `packages/business-logic/src/inventory.ts` |
| Receipts | `packages/receipts/src/index.ts` |

Mobile already uses integer minor units and decimal conversion only at the boundary. Keep that.

## 10. UI/UX and correctness issues

### Critical layout defect

- Missing `SafeAreaProvider` was real and fixed.
- Clamping insets fixed onboarding.
- POS shell top band remains unresolved on device. Evidence: header nodes around `y=491px`, consistent with an unclamped raw inset. This is the exact user-reported “why this much space?” issue and remains open.

### Design consistency

- Three UI layers coexist: `design-system/`, `ui.tsx`, `kit.tsx`/`designSystem.tsx`.
- 176 `style={{...}}` usages in `src/**/*.tsx`; NativeWind is primary but not exclusive.
- New screens hard-code English strings while legacy screens use `useT()`.
- No bundled font assets; `system-ui` only.
- Printer Settings shows `Badge label="Placeholder"` — honest, but not a real workflow.

### Native behavior gaps

- No native render tests, gesture tests, or e2e.
- No confirmed keyboard-avoidance validation on Android.
- No pull-to-refresh on all list screens, though several use `RefreshControl`.
- No conflict-resolution UI for terminal offline queue conflicts.
- No realtime updates on mobile.
- No stack navigation for detail workflows.

### Correctness gaps

- `CheckoutScreen.handlePay()` can double-submit while `busy`.
- Hard-coded `walk-in` customer conflicts with `buildCreateOrderInput()` excluding it.
- `APP_ROUTES` omits `/products` and `/shift`.
- New SQLite queue and legacy Zustand queue have different conflict semantics.
- Two API clients; only one applies pairing headers globally.
- `gradle.properties` contains local ephemeral signing values; APK is validation-only, not distribution-ready.
- Debug build uses release signing config.

## 11. Performance issues

Present and good:

- `FlashList` for Sell and redesigned lists.
- `memo` on `ProductCard`.
- `updatedSince` catalog refresh with merge.
- Pure responsive layout helpers.

Problems:

- No pagination anywhere in `src` — no `onEndReached`, `fetchNextPage`, `pageParam`, `hasNextPage`.
- Performance tests are source-string assertions, not runtime measurements.
- High inline-style count can cause extra work and inconsistent theming.
- No measured before/after re-render or frame-time data.

## 12. Prioritized implementation plan

### Phase 2 — Native design system foundation

Goal: one styling system, one provider chain, correct safe areas, reusable components.

Work:

- Converge on `src/components/design-system/` only for new screens.
- Add `AppHeader`, `AppCard`, `AppInput`, `StatusBadge`, `SearchBar`, `ConfirmationDialog`, `LoadingState`, `EmptyState`, `ErrorState` where missing.
- Centralize safe-area handling through `safeTopInset`/`safeBottomInset`; fix the POS shell top band.
- Reduce inline styles to tokens/classes where they affect layout consistency.
- Keep both toasts temporarily only if legacy routes still need them; retire legacy after Phase 3.

Gate 2 verification:

- `typecheck`, `lint`, `test`.
- Fresh APK build + install.
- `uiautomator` confirms POS shell header starts near the top and no blank band remains.

### Phase 3 — Navigation and screen redesign

Goal: native-feeling navigation and complete core POS workflows.

Work:

- Replace local tab state with URL-synced navigation.
- Add stack routes: product detail, order detail, checkout, settings sub-pages.
- Redesign Sell, Cart, Checkout, Orders, Products first.
- Add table selection/transfer in Sell.
- Add kitchen board and customer basics after core POS is stable.
- Fix `APP_ROUTES`, Android back behavior, and checkout double-submit.
- Remove or clearly quarantine legacy routes only after replacements are verified.

Gate 3 verification:

- Phone and tablet layouts on the physical device.
- Real order creation/refund against the deployed API.
- Back button behavior from each stack screen.

### Phase 4 — Reactive state management

Goal: one source of truth per concern.

Work:

- Retire legacy API/offline providers from active paired flows.
- Keep server data in TanStack Query; keep only cart/draft/UI state in Zustand.
- Centralize pairing/JWT headers in one client.
- Add targeted cache invalidation on order/payment/kitchen events.
- Use selectors to avoid whole-store re-renders.

### Phase 5 — Offline and synchronization

Goal: never lose or duplicate a sale.

Work:

- Keep SQLite queue as authoritative mobile outbox.
- Converge legacy queue behavior into it.
- Add visible pending/conflict states and retry UI.
- Preserve `clientId`/`Idempotency-Key` on every replay.
- Test airplane-mode → reconnect → single synced order/payment.

BLOCKED until verified: backend conflict handling for stock/price changes must be exercised end-to-end before claiming offline completeness.

### Phase 6 — Realtime

Goal: reuse existing Socket.IO, not invent a new transport.

Work:

- Add mobile socket client using existing backend rooms/events.
- Update Query caches surgically, not duplicate server data in Zustand.
- Add kitchen live updates and order status refresh.
- Handle reconnect/refetch and own-echo filtering.

### Phase 7 — Final testing and release hardening

Work:

- Typecheck, lint, unit tests, production APK build.
- Device QA: small phone, large phone, tablet, rotation, offline, pairing, PIN, order, refund, table transfer, kitchen updates.
- Compare against this baseline.
- Replace ephemeral signing key before distribution.
- Decide whether to keep `apps/web/public/downloads/skyview-pos.apk` publish step.

## 13. Verification summary

| Label | Item |
|---|---|
| VERIFIED | Read-only inspection of web, mobile, backend, schema, routes, endpoints, state, tests, build config |
| VERIFIED | Clean `feat/native-pos-rebuild` branch; baseline typecheck, lint, 167 tests, doctor and Metro bundle export all PASS |
| VERIFIED | Historical device run fixed the POS shell top band (header y≈170px) but this autonomous run does not rely on it |
| NOT VERIFIED | Any device-only item in this run: haptics, gestures, printing, tablet rendering, measured performance |
| NOT VERIFIED | Native render/e2e tests are not available in the installed toolchain |
| BLOCKED | Android emulator has no hardware acceleration; no device is used in this run |
| BLOCKED | No live PSP, no PIN provisioning endpoint, no physical printer on this machine |

## 14. Remaining issues and risks

1. POS shell blank top band is still present despite onboarding fix.
2. Dual auth/API/offline/UI systems increase regression risk.
3. No native/e2e tests; current tests cannot catch layout crashes.
4. No pagination; large menus may degrade on low-end devices.
5. Offline conflict UI missing.
6. Realtime missing on mobile.
7. Split bills, kitchen, tables, customers, receipts are web-complete but mobile-missing.
8. Checkout double-submit and hard-coded customer must be fixed before Phase 3 sign-off.
9. APK uses ephemeral validation signing; not distribution-ready.
10. Cleartext LAN HTTP is intentional but broad; production builds should prefer HTTPS.

## 15. Existing mobile UI: replacement plan

Every current route is classified. **UI REPLACE** means the screen JSX is deleted
and rewritten from scratch in `src/features/*` with a thin `src/app` route file;
**LOGIC KEEP** means services/hooks/stores are retained unchanged; **REMOVE**
means the route is dead or superseded and must not ship.

| Current route / file | Classification | Replacement | Logic retained |
| --- | --- | --- | --- |
| `src/app/_layout.tsx` | UI REPLACE (minimal) | Root provider/navigator shell with clamped safe area | `AppProviders`, `SessionBootstrap`, `themeVars` |
| `src/app/index.tsx` | REMOVE | Redirect handled by `SessionBootstrap` decision | None |
| `src/app/sign-in.tsx` | REMOVE | Superseded by `/login` PIN flow | Legacy password login API only if reused by adapter |
| `src/app/access-denied.tsx` | UI REPLACE | Permission-denied state inside new shell | `canUseScreen` / RBAC |
| `src/app/(onboarding)/connect.tsx` | UI REPLACE | New `ConnectScreen` | URL/pairing parsing, secure storage, probe |
| `src/app/(onboarding)/login.tsx` | UI REPLACE | New `LoginScreen` | PIN request mapper, session store, keypad logic |
| `src/app/(app)/_layout.tsx` | UI REPLACE | New `PosShell` with URL-synced tabs | Session guard, permissions, sign-out action |
| `src/app/(app)/pos.tsx` | UI REPLACE | New `SellScreen` + `ProductGrid` + cart bar | Sell queries, cart store, totals, barcode SKU lookup |
| `src/app/(app)/products.tsx` | UI REPLACE | New `ProductsScreen` | Product/stock queries and filters |
| `src/app/(app)/orders.tsx` | UI REPLACE | New `OrdersScreen` | Order queries, filters, refund mutation |
| `src/app/(app)/order-detail.tsx` | UI REPLACE | `OrderDetailSheet`/stack route | Order detail query, refund actions |
| `src/app/(app)/checkout.tsx` | UI REPLACE | `CheckoutScreen` step flow | Payment mutation, idempotency, offline queue |
| `src/app/(app)/dashboard.tsx` | UI REPLACE | New `DashboardScreen` | Report queries |
| `src/app/(app)/tables.tsx` | UI REPLACE | New `TablesScreen` | Floor/table queries and mutations |
| `src/app/(app)/kitchen.tsx` | UI REPLACE | New `KitchenScreen` | Ticket queries/status mutations |
| `src/app/(app)/customers.tsx` | UI REPLACE | New `CustomersScreen` | Customer queries and create/update |
| `src/app/(app)/inventory.tsx` | UI REPLACE | New `InventoryScreen` | Ingredient stock queries |
| `src/app/(app)/reports.tsx` | UI REPLACE | New `ReportsScreen` | Dashboard/sales report queries |
| `src/app/(app)/shift.tsx` | UI REPLACE | New `ShiftScreen` | Shift queries/mutations |
| `src/app/(app)/settings.tsx` | UI REPLACE | New `SettingsScreen` | Connection, theme, locale, permissions |
| `src/app/(app)/menu.tsx`, `staff.tsx`, `notifications.tsx`, `more.tsx` | REMOVE or fold into replacements | Covered by Products / Shift / Settings | No unique working logic beyond queries already mapped |
| `src/components/ui.tsx`, `kit.tsx`, `designSystem.tsx` | REMOVE after migration | Single `src/components/design-system/` | Non-UI helpers only, moved before deletion |
| `src/components/design-system/*` | UI REPLACE (rewrite in place) | New Night Service components | No business logic in these files |

The rebuild deletes old UI files rather than keeping parallel versions. Any
legacy logic that is still needed is extracted into `src/features/*` or `src/lib/*`
before the JSX is removed.
