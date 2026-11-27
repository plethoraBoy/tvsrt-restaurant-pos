# Architecture audit — state, server data, offline, realtime

Status: **Phase 1 (read-only). No runtime code changed.**  
Branch: `architecture/state-offline-upgrade` (created from a clean `main`).  
Date: 2026-11-25.

## 0. Phase 0 baseline (VERIFIED)

Commands run from `restaurant-pos/` with Corepack Yarn 4.18.1:

| Check | Command | Result |
| --- | --- | --- |
| Types | `corepack yarn workspace @restaurant-pos/web typecheck` | PASS (no output) |
| Lint | `corepack yarn workspace @restaurant-pos/web lint` | 0 errors, **1 pre-existing warning** — `AppLayout.tsx:369` `branchLabel` unused |
| Production build | `corepack yarn workspace @restaurant-pos/web build` | PASS — Next.js 16.4.6, 269 pages generated, standalone server prepared |

Installed versions checked from `node_modules` (no install performed):

| Package | Installed | Note |
| --- | --- | --- |
| `next` | 16.4.6 | App Router, Turbopack |
| `react` / `react-dom` | 19.3.0 | React 19 |
| `@tanstack/react-query` | **5.108.2** | v5 API (`gcTime`, not `cacheTime`) |
| `zustand` | **5.1.0** | v5 API |
| `zod` | 4.6.7 | schemas already exist in `packages/validation` |
| `socket.io-client` | 4.8.4 | realtime transport in use |
| `dexie` / `dexie-react-hooks` | **NOT INSTALLED** | Phase 5 needs approval to add |
| `@supabase/supabase-js` | **NOT INSTALLED** | Assumption: no Supabase Realtime; realtime is Socket.IO on the existing backend |
| `idb` / `localforage` | NOT INSTALLED | existing IndexedDB code is hand-rolled |

Assumptions stated up front:
1. No Supabase Realtime client exists; Phase 6 consolidates the existing Socket.IO subscriptions rather than adding a new SDK.
2. Dexie is not installed; Phase 5 will require an explicit approval to add one dependency before any install.
3. Money must keep the existing split representation: client/shared integer minor units (paise) via `packages/business-logic/src/money.ts`, backend Prisma `Decimal` with HALF_UP rounding via `backend/src/nest/common/money.ts`.

## 1. Next.js / rendering / auth

- **Framework:** Next.js 16.4.6 App Router, Turbopack, React 19.3.0. Root layout is `apps/web/src/app/[locale]/layout.tsx:116-135` (server component); no root `src/app/layout.tsx`.
- **Rendering strategy:** server shells exist for `pos/page.tsx` (Suspense around client `PosTerminalEnhanced`), `automation`, `integrations`, `enterprise/[key]`, `tables/live`, plus redirects `theme-builder` and `dashboard`. Nearly all other `(app)` pages are client components (`"use client"` at line 1), including dashboard, orders, menu, kitchen, tables, customers, inventory, reports, settings, theme designer.
- **Business data:** fetched **entirely client-side** with React Query + axios `@/lib/api` (dashboard `:84-117`, reports `:93-161`, orders `:105-108`, `hooks/usePosData.ts:38-79`). Server components fetch no business data — only translations and route-handler calls to backend. **No `HydrationBoundary`, `dehydrate`, `prefetchQuery`, or server QueryClient anywhere.**
- **Auth:** JWTs in localStorage (`authStore.ts:25-59`); 15m access / 7d rotating refresh (`backend/src/utils/jwt.ts:5-14`, `auth.controller.ts:14-74`); client gate `(app)/layout.tsx:32-115` (hydration-safe mount, RBAC fallback, `/auth/me` re-fetch `:66-86`, redirect to login `:55-62`); server authorization via global `JwtAuthGuard` + `PermissionsGuard` (`app.module.ts:131`, `jwt-auth.guard.ts:8-39`, `permissions.guard.ts:9-36`). `src/proxy.ts:23-35` only handles next-intl and Socket.IO rewrite — **no server-side auth middleware**. Session idle guard exists (`useSessionGuard.ts:20-67`) but is not mounted; AppLayout sign-out (`AppLayout.tsx:411-413`) bypasses `performLogout()` (`auth/logout.ts:7-34`).
- **No Supabase client/dependency.** Realtime is Socket.IO on the existing backend.

## 2. Existing state inventory

### 2.1 Zustand stores (6, all plain `create()`, no middleware)

No `persist`, `devtools`, `subscribeWithSelector`, `partialize`, `version`, `migrate`, or `skipHydration` anywhere. Persistence is hand-rolled `localStorage` with manual `hydrate()` actions. There is no full-store `reset()` (only domain resets such as `cart.clear`, `auth.logout`, `navigation.resetPersonal`, `themeBuilder.reset`).

| Store | File | State | Persistence | Consumers |
| --- | --- | --- | --- | --- |
| `useCartStore` | `apps/web/src/store/cartStore.ts:103` | state `:46-64`: lines, notes, orderType, tableId, customerId/Name, charges, idempotencyKey, held, taxRule, hydrated | `pos_cart_v2` `:12`, `readPersisted:73`, `writePersisted:83`; every mutation rotates `idempotencyKey` via `commit:104` | `PosTerminal.tsx:39`, `PosTerminalEnhanced.tsx:126`, `CartPanel.tsx:76`, `PosCartPanel.tsx:72`, `PosOrderSetupCard.tsx:50` |
| `useAuthStore` | `apps/web/src/store/authStore.ts:34` | user, accessToken, refreshToken `:15-23` | `user/accessToken/refreshToken` read at module init `:25-37` | API client, permissions, layout/guard, ~20 pages |
| `useNavigationStore` | `apps/web/src/store/navigationStore.ts:143` | collapsed, expanded, layout, mobileMode, surface, favorites, pinned, recent `:20-41` | `pos_navigation_v1` `:3`, manual `persist:119` | `AppLayout.tsx`, navigation settings, responsive preview |
| `useThemeStore` | `apps/web/src/store/themeStore.ts:76` | theme light/dark/system + hydrate/setTheme `:70-74` | `localStorage["theme"]` `:10,20,85`; OS scheme via `useSyncExternalStore` `:102-112` | `Providers.tsx`, ThemeToggle/Switcher, themeBuilderStore |
| `useThemeBuilderStore` | `apps/web/src/store/themeBuilderStore.ts:2171` | config, previewConfig, library, scoped config metadata, undo/redo stacks `:2087-2164` | manual localStorage `:53-59`; server-authoritative scoped config via `/settings/theme-config`, `expectedVersion` + serialized save queue `:2169,2219` | Providers, theme designer/preset library, dashboard custom sections |
| `usePosLayoutStore` | `apps/web/src/lib/pos/layoutStore.ts:32` | `mode: standard|touch` `:7-12` | `pos_layout_v1` `:3,14-29` | `PosTouchLayout.tsx`, `PosTerminalEnhanced.tsx` |

**Whole-store subscriptions (no selector)** — all five re-render on every cart change:
`PosTerminal.tsx:39`, `PosTerminalEnhanced.tsx:126`, `CartPanel.tsx:76`, `PosCartPanel.tsx:72`, `PosOrderSetupCard.tsx:50`.

**Non-Zustand external stores** that also hold state:
- `lib/queueStore.ts:244-287` — custom Map+listeners+stable snapshot, IndexedDB `:171-189`, online/offline `:237-242`, localStorage migration `:303-334`; used by `useConnectivity.ts:24` and `SyncStatus.tsx`.
- `hooks/useHash.ts:5-62` — module-level hash store patching `history.pushState/replaceState` `:40-48`.
- `hooks/useNotificationCenter.ts:35,306-320` — dismissed-ids store + 3 queries.
- `AppLayout.tsx:82-108` — 60s clock store.
- `KitchenBoard.tsx:31,46-50` — mute flag; `lib/pos/heldDrafts.ts` — IndexedDB drafts; `lib/socket.ts` — singleton socket.

### 2.2 Contexts / reducers

No `createContext` and no `useReducer` in app source. Only third-party providers: `QueryClientProvider` + `ToastProvider` in `components/providers/Providers.tsx:41-48`, and `LocaleProvider.tsx:21-37` (locale state + custom change event).

### 2.3 TanStack Query today

- Only `new QueryClient()` at `Providers.tsx:12` — **zero defaults**. Effective defaults: `staleTime:0`, `gcTime:5min`, `retry:3`, `refetchOnWindowFocus:true`, `refetchOnReconnect:true`.
- Key factories exist only for automation (`components/automation/api.ts:12-17`) and integrations (`components/integrations/api.ts:9-13`). Everything else uses ad-hoc constants or inline arrays.
- No optimistic updates (`onMutate` absent), no `select`, no `placeholderData`.
- Local overrides: `staleTime` 60s/30s/120s/5min in a handful of files; `retry:false` for search/notification/noisy queries; polling 15s dashboard and 5s backend status.
- Whole-cache invalidation on branch switch: `BranchSelector.tsx:57,72` and `AppLayout.tsx:151` call `invalidateQueries()` with no filter.
- Mutations use `onSuccess: invalidateQueries` with no rollback pattern; payments/orders refund flows have local idempotency keys.

## 3. API / auth / realtime / calculations

### 3.1 Clients and errors

- Web uses `apps/web/src/lib/api.ts:5` — `axios.create({baseURL:"/api"})`; auth header `:61-65`; 401 single-flight refresh `:7-9,19-45,67-87`; public-path bypass `:12-26`.
- `packages/api-client/src/index.ts:83-250` exists with a richer `ApiClient` (route map, `ApiError`, auto `Idempotency-Key` `:199-202`, timeout) but **is not imported by web `src`** — web only declares/transpiles it.
- Backend error envelope: `{statusCode, code, message, error, path, requestId, timestamp}` (`backend/src/nest/common/filters/all-exceptions.filter.ts:87-95`; Express mirror `errorHandler.ts:43-50`). Web normalizes via `packages/shared/src/i18n.ts:116-174` (`resolveApiMessage` prefers stable `code`, ignores free text), `hooks/useApiErrorMessage.ts:12-15`, `components/business/apiError.ts:4-6`. Login has a local mapper (`login/page.tsx:101-114`).
- Toast surfaces: shared `ToastProvider` (`Providers.tsx:42-47`) and POS-local `PosToast.tsx`/`components/pos/ui.tsx`. Retry: only 401 refresh; offline backoff lives in `lib/syncEngine.ts:18-31,251-260`.

### 3.2 Auth

- JWTs in `localStorage` (`authStore.ts:25-59`), remember-me flag `skyview.rememberMe` (`components/auth/session.ts:4,63-79`), refresh 15m access / 7d refresh with rotating families (`backend/src/utils/jwt.ts:5-14`, `auth.controller.ts:14-74`).
- Route gating `(app)/layout.tsx:34-39,55-86` plus server guards (`jwt-auth.guard.ts:8-39`, `permissions.guard.ts:9-36`, Express `middleware/auth.ts:21-65`). Effective grants combine static role matrix + DB `RolePermission` rows (`backend/src/nest/common/effective-permissions.ts`).
- `useSessionGuard.ts` exists but is not mounted; AppLayout sign-out does not call `performLogout` (see `auth/logout.ts:16-20`).
- No Supabase client. No cookie auth (only locale cookie).

### 3.3 Realtime

- Singleton Socket.IO client `lib/socket.ts:13-43` (`io("/")`, rooms `join:branch`/`join:kitchen`, token refresh `:36-43`).
- Two subscribers: `hooks/usePosLiveSync.ts:18-52` (POS, 5 events + connect/online/offline) and `components/kitchen/useKitchenLiveSync.ts:13-34` (KDS, 3 events).
- Events only call `queryClient.invalidateQueries(["orders"|"dashboard"|"kitchen"])` — payloads are not merged into cache. `LiveTableView.tsx` has **no subscription**; manual refresh only.
- Backend emitters: `backend/src/lib/socket.ts:24-120`, `orders.service.ts`, `kitchen.controller.ts:103-105`, `payments.service.ts`.

### 3.4 Business logic and money

- Client/shared integer minor units: `packages/business-logic/src/money.ts:3-14` (`decimalToMinor`), `:36-56` (`allocateByWeights` largest remainder), `:23-34` formatting; tax `tax.ts:4-50`; order totals/discounts `order.ts:9-88`; POS wrapper `packages/pos-core/src/cart.ts:105-143`, draft Zod `order.ts:99-141`.
- Backend Prisma Decimal with HALF_UP: `backend/src/nest/common/money.ts:5-17,27-37,67-124`.
- Splits: `apps/web/src/lib/tables/split-allocation.ts:1-50`, schemas `lib/tables/validation.ts:32-65`, backend `orders.service.ts:559-579` + `split-state.ts:34`.
- Merge/transfer: `apps/web/src/lib/tables/merge.ts:3-24`, `lib/tables/api.ts:51-67`, backend `floors/merge-state.ts:23`.
- Idempotency: cart key rotation in `cartStore`, payment key in `orders/page.tsx:96-99`, refund key `refunds/page.tsx:36-40`; backend replay store `backend/src/nest/common/idempotency.service.ts:36-134` used by orders/payments/inventory.
- Characterization tests already exist: `packages/business-logic/tests/business-logic.test.ts:27-124`, `packages/pos-core/tests/pos-core.test.ts:64-176`, `backend/tests/money.test.ts:4-64`, `order.test.ts`, `e2-pos-business.test.ts`, `split-settlement.test.ts`, `idempotency.test.ts`, `payments-idempotency-contract.test.ts`, web `tests/tables/split-allocation.test.ts`, `tests/business/paymentIdempotency.test.ts`.

### 3.5 Zod at boundaries

`packages/validation/src/index.ts` ships login/reset/order/payment/refund/menu/table/stock/customer/preferences schemas (`:9-144`). Web uses them at login (`zodResolver`, `login/page.tsx:74,87,97`) and POS draft validation (`pos-core/src/order.ts:3,127-130`). Backend has its own validation (`nest/common/input-validation.ts:5-23`, module schemas). Web also has local `lib/tables/validation.ts:7-65`.

## 4. Data flow map (before)

```mermaid
flowchart LR
  UI[Client pages + POS components] -->|useQuery / mutations| AX[@/lib/api axios]
  AX -->|Bearer + Idempotency-Key| NG[Next rewrites /proxy.ts]
  NG --> API[Backend Nest/Express]
  API --> DB[(Postgres)]
  SOCK[socket.io singleton] -->|branch/kitchen rooms| API
  SOCK -->|events: order:new, order:updated, ticket:updated, item:updated| UI
  UI -->|broad invalidateQueries| QC[(React Query cache)]
  UI -->|whole-store useCartStore()| ZS[(Zustand singletons)]
  ZS -->|manual localStorage| LS[(localStorage)]
  UI -->|POST /orders only| IDB[(IndexedDB queue)]
  IDB -->|syncQueue from settings/POS mount| AX
```

| Domain | Fetching component(s) | Service | Resulting state |
| --- | --- | --- | --- |
| Auth/permissions | `login/page.tsx:120`, `(app)/layout.tsx:66-86` (`/auth/me` effect) | `/auth/login`, `/auth/me`, `/auth/refresh` | `authStore` (tokens + mirrored user/permissions) |
| Menu/products | `menu/page.tsx:60-65`, `hooks/usePosData.ts:39-47`, recipe/variant editors | `/categories`, `/menu-items`, `/recipes` | Query cache only; form state local |
| Cart | `PosTerminal*.tsx`, `CartPanel.tsx`, `PosCartPanel.tsx` | local + `pos-core` calculations | `cartStore` + localStorage `pos_cart_v2`; held drafts in IDB |
| Tables | `tables/page.tsx:49-76`, `LiveTableView.tsx:33,83-88`, `usePosData` | `lib/tables/api.ts:16-79` | Query keys `["floors"]`, `["table-orders"]`; selection local/`cartStore.tableId` |
| Orders | `orders/page.tsx:105-109`, POS submit, `LiveTableView` | `/orders`, `/orders/:id`, status | Query `["orders",branchId,status]`, `["order",id]`; queue on offline |
| Kitchen | `KitchenBoard.tsx:60-66`, dashboard, notification center | `/kitchen/tickets` GET/PATCH | Query `["kitchen",...]`; socket invalidation |
| Customers | `customers/page.tsx:49-52`, `usePosData`, dialogs | `/customers`, feedback, loyalty | Query; selection in cart or local dialog state |
| Inventory | `inventory/page.tsx:84-105`, batch/PO panels | `/ingredients*`, `/waste` | Query (many ad-hoc keys) |
| Payments | `orders/page.tsx:127-145`, refunds, taxes/discounts | `/payments*`, idempotency keys | Query + local dialog state; **not queued offline** |
| Receipts | `invoices/page.tsx:53-93`, `PosPrintActions.tsx` | `/invoices/*`, desktop bridge | Query + sessionStorage reprint hint |
| Reports | `reports/page.tsx:94-140`, dashboard, audit | `/reports/*`, `/audit` | Query with local filter state |
| Settings | `BusinessSettingsPanel.tsx:44-70`, theme designer | `/settings*`, `/enterprise/resources/themeProfiles` | Business settings in Query; theme config mirrored into `themeBuilderStore` |

## 5. Findings (risk-ranked)

**F1 — Re-render hotspots / duplicate state**
- Whole-store `useCartStore()` in 5 POS components (`PosTerminal.tsx:39`, `PosTerminalEnhanced.tsx:126`, `CartPanel.tsx:76`, `PosCartPanel.tsx:72`, `PosOrderSetupCard.tsx:50`) re-renders all on any cart mutation. `PosTerminalEnhanced.tsx` is ~600 lines with 10+ local states.
- `AppLayout.tsx:251-343` subscribes to auth user, 8 navigation slices, full `themeBuilderConfig`, and a 60s clock, recomputing nav/breadcrumb on every tick.
- `Providers.tsx:15-38` subscribes to full `themeBuilder.config` + `previewConfig` and re-applies CSS variables on every change.
- Module-level Zustand singletons and mutable globals (`authStore`, `cartStore`, `queueStore.entries`, `offlineQueue.webEngine`, `api.refreshPromise`, `socket.ts` singleton) are per-process globals. No server component currently mutates them, but they would leak across SSR requests if used that way — per-request store factory is required before any server prefetch.

**F2 — Server-state duplication / redundant fetches**
- `new QueryClient()` with **zero defaults** (`Providers.tsx:12`): `staleTime:0`, `retry:3`, `refetchOnWindowFocus/Reconnect:true` globally — noisy refetches, no per-resource policy.
- No domain key factories; same endpoint under different keys avoids dedupe:
  - `/orders`: `["orders",…]`, `["invoice-orders"]`, `["refund-orders"]`, `["nav-search","orders"]`.
  - `/menu-items`: `["menuItems","pos"]`, `["menuItems"]`, `MENU_KEY`, nav-search.
  - `customers`, `kitchen/tickets`, `reports/dashboard`, `batches/expiring` each fetched by 2–3 unrelated keys.
- Whole-cache invalidation on branch switch (`BranchSelector.tsx:57,72`, `AppLayout.tsx:151`).
- `/auth/me` is still an effect (`(app)/layout.tsx:66-86`) rather than a query; `useSessionGuard` is not mounted; logout bypasses `performLogout`.

**F3 — Offline gaps and data-loss risk (must fix before Dexie work)**
- Only `POST /orders` is queued when `!navigator.onLine` (`PosTerminal.tsx:108-115`, `PosTerminalEnhanced.tsx:279-290`). `POST /payments`, refunds, kitchen ticket PATCH, and all other mutations surface an error toast and are **dropped**.
- `enqueue()` is fire-and-forget, and the cart/held draft is cleared immediately after; a failed IDB write could lose the order. Must write outbox + local order in one transaction before reporting success.
- `isOnline()` uses only `navigator.onLine` (`queueStore.ts:218-220`) — no real reachability check.
- Sync engine `start()` is only called by `SyncStatus` on the **settings page** (`settings/page.tsx:71`); POS calls `syncQueue()` on mount and `online`. No single-flight guard across tabs; no Web Locks/BroadcastChannel. `failed` entries are not auto-retried (`isDue` `:318-326`); max 5 attempts.
- `SyncStatus` UI exists (`components/common/SyncStatus.tsx:25-43`) — reusable for pending/failure indicator, no new UI needed.
- No `navigator.storage.persist()`, no quota handling, no outbox export/diagnostics, no cache warm-up. No IndexedDB product/menu cache beyond held drafts and the queue.
- **No E2E with `context.setOffline()` anywhere**; Playwright POS/KDS tests are online-only.

**F4 — Realtime**
- Two independent socket subscriber hooks with broad invalidation; no ref-counting, no echo suppression, no payload-to-cache merge, no reconnect refetch, no throttling. `LiveTableView.tsx` has no live subscription at all (manual refresh only).
- Socket.IO singleton created at module scope (`lib/socket.ts:13-17`) with `autoConnect:false`.

**F5 — Money / business logic**
- Split representation is intentional: client/shared integer minor units (`packages/business-logic/src/money.ts`), backend Prisma Decimal HALF_UP (`backend/src/nest/common/money.ts`). Characterizing tests already exist (see §3.4). **Do not reimplement**; add tests before any refactor.
- Backend idempotency already exists (`Idempotency-Key` + replay store), so outbox retries can reuse the same key without backend schema changes.

**F6 — Build/performance evidence**
- No bundle analyzer or `ANALYZE` flag; largest raw chunks on disk ~409 KB / 291 KB / 224 KB. No baseline re-render counts or API-call-per-screen measurements. Phase 7 must measure before optimizing.

**F7 — Test baseline gaps**
- 2 web unit tests already fail on `main` and are unrelated to this work: stale `bg-white/[0.16]` assertion in `tests/layout/appLayout.test.tsx:298` (code uses `0.14`) and Radix sheet teardown in `tests/pos/terminal.test.tsx:207`. Do not mask them; track as pre-existing.

## 6. Prioritized implementation plan (file-level, incremental)

All phases produce one-concern conventional commits. Rollback = `git revert <sha>`; each increment keeps the old service functions as queryFns and deletes superseded code only after the new path is verified. No UI, route, API, schema, or copy changes.

**Phase 2 — Foundation (no behavior change)**
1. `components/providers/Providers.tsx:12` — keep client-created `QueryClient`, add centralized defaults: `staleTime` per resource (not global), `gcTime: 5min`, bounded retry with backoff and **no retry on 4xx**, `refetchOnReconnect: true`, `refetchOnWindowFocus` decided per resource. Preserve existing local `retry:false` overrides.
2. New `src/lib/query/keys.ts` — typed key factories (`orderKeys.list(filters)/detail(id)`, `menuKeys`, `tableKeys`, `kitchenKeys`, …). Migrate only after tests.
3. New `src/lib/api/errors.ts` — normalize axios errors into `{kind: network|auth|validation|server|conflict, code, status, message}` by reusing `resolveApiMessage` (`packages/shared/src/i18n.ts:116-174`); keep all user-facing strings via existing toast/alert.
4. New `src/lib/network/online.ts` — `navigator.onLine` + real reachability probe (HEAD `/api/health` with timeout), replacing `queueStore.isOnline` only after characterization tests.
5. Add characterization tests for totals/tax/discount/idempotency (existing suites listed in §3.4 are the baseline; extend only where a gap is found) before touching calculation paths.

**Phase 3 — Server state, one domain per increment**
Order: auth/permissions → menu → tables → customers → orders → inventory → settings → reports.
- auth: move `/auth/me` effect (`(app)/layout.tsx:66-86`) into a query; keep tokens/remember-me in `authStore`; wire `performLogout()` into `AppLayout.tsx:411-413`; reset Query cache and queue on logout.
- menu: unify `/menu-items` query keys; `usePosData.ts:38-79` becomes composed queries with `select` so the 5 consumers stop re-rendering on unrelated fields.
- tables: `LiveTableView.tsx` gains a socket subscription that updates `["table-orders"]` surgically (Phase 6 hook), no new UI.
- orders/inventory/settings/reports: targeted invalidation via key factories; replace whole-cache invalidations on branch switch; pagination/infinite for order history and reports only if profiling/justification shows need; `placeholderData` for list transitions. No optimistic updates for payments, stock, or server-assigned order numbers.

**Phase 4 — Zustand**
- No new stores: cart already covers order draft/table/customer selection; branch context becomes a derived selector over `/auth/me` data, not a store of server records.
- Add `reset()` to the 6 stores; wire all resets to logout and branch switch.
- Replace the 5 whole-store `useCartStore()` calls with field selectors and `useShallow` for multi-field selections.
- Convert hand-rolled persistence to `persist` with `partialize`, `version`, `migrate`, and `skipHydration`/hydrated flag — only for cart draft, selected table, UI prefs, terminal layout. Never persist tokens. Verify no hydration mismatch (values render after mount).
- Keep `themeBuilderStore` scoped config as-is until its server-versioned contract is fully characterized.

**Phase 5 — Offline (BLOCKED until Dexie install is approved)**
- Keep the existing IDB queue/held drafts as the source schema; wrap/extend with Dexie versioned migrations, not a parallel outbox. `outbox` fields as specified, plus existing `conflict`/`lastError`/`nextAttemptAt`.
- Write outbox + local order atomically before UI success; queue payments, refunds, and kitchen status changes with idempotency keys.
- Single-flight sync with Web Locks API + BroadcastChannel fallback; FIFO per entity; existing 1s→60s backoff/jitter policy; reconcile `syncing` → `pending` on startup.
- Conflict policy: server-authoritative for order numbers, stock, prices; mark `conflict` and surface through existing `SyncStatus`/toast — never discard.
- Request `navigator.storage.persist()`, handle quota, add diagnostics export from the outbox. Cache warm-up on login/background; explicit offline read path via Query `initialData` from Dexie (chosen over a persister to keep the server authoritative and avoid duplicated write paths).
- Offline support matrix to publish: menu browsing from cache, cart/draft/table selection, cash order queueing, local receipt from cached data; **not** card payments, live stock, or server-order-number-dependent actions.

**Phase 6 — Realtime**
- One ref-counted subscription manager wrapping the existing `lib/socket.ts` singleton; one channel per topic per terminal; cleanup on unmount/logout/branch switch; StrictMode-safe.
- Events update Query cache with `setQueryData`/targeted invalidation; ignore own mutations by client id; refetch on reconnect; batch high-frequency `ticket:updated` events.
- Add Live Tables and table-status coverage; remove the two ad-hoc subscriber hooks only after the manager is verified.

**Phase 7 — Verification/performance**
- Measure first (React Profiler, bundle-size comparison from `next build`, network-call counts per screen), then apply `next.dynamic` / memoization / virtualization only where evidence justifies. Report before/after numbers.
- E2E offline scenarios with `context.setOffline()`, double-click submit, two tabs, two terminals on one table — zero lost/duplicated orders or payments.
- Final gate: types/lint/build at or better than baseline, no new warnings, no UI regressions, no whole-store subscriptions, no server data in stores.

## 7. Store justification (which stores are actually needed)

| Candidate | Verdict | Evidence |
| --- | --- | --- |
| Cart | **Needed** — real transactional client state shared by 5 components; survives reload; idempotency invariant | `cartStore.ts:28-38,104-107,132-165` |
| Order draft | **Not needed** — the cart snapshot *is* the draft; held drafts are already IndexedDB | `cartStore.ts:28-38`, `lib/pos/heldDrafts.ts` |
| Table selection | **Not needed** — already `cartStore.tableId` + URL `?table=`; tables page uses local state | `cartStore.ts:32,145`, `PosTerminalEnhanced.tsx:128-133`, `tables/page.tsx:43` |
| Customer selection | **Not needed** — `cartStore.customerId/Name` + local dialog state | `cartStore.ts:146-147`, `customers/page.tsx:45-47` |
| Auth metadata | **Partly** — tokens/remember-me are client-owned; `user`/`permissions`/`branchId` are server cache from `/auth/me` | `authStore.ts`, `(app)/layout.tsx:66-86` |
| UI/preferences | **Needed, already present** — navigation, theme mode, POS layout, dismissed notifications | `navigationStore`, `themeStore`, `layoutStore`, `useNotificationCenter` |
| Settings/preferences | **Split correctly** — local prefs in stores; business settings stay in Query | `advanced/BusinessSettingsPanel.tsx:44-70` |
| Restaurant/branch context | **No new store** — `branchId` is mirrored server metadata read from `authStore` in ~13 files; use a single derived selector/context fed by `/auth/me` instead of a store holding server records | list in state probe |

## 8. Open questions for approval gate

1. Approve adding **Dexie** (and optionally `dexie-react-hooks`) in Phase 5? Nothing is installed today.
2. Confirm Socket.IO consolidation is the intended realtime path (no Supabase JS present).
3. Confirm money representation stays split (client minor units / backend Decimal) — no schema change.
4. Confirm no UI changes means existing loading/error components and copy must be reused verbatim.
