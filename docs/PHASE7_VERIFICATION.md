# Phase 7 verification (VERIFIED / NOT VERIFIED)

Date: 2026-11-25 · Branch: `architecture/state-offline-upgrade`

## Commands and results

| Check | Command | Result |
| --- | --- | --- |
| Types | `corepack yarn workspace @restaurant-pos/web typecheck` | **VERIFIED** — pass |
| Lint | `corepack yarn workspace @restaurant-pos/web lint` | **VERIFIED** — 0 errors, 1 pre-existing warning (`AppLayout.tsx:370`) |
| Build | `corepack yarn workspace @restaurant-pos/web build` | **VERIFIED** — pass, 269 pages, standalone server prepared |
| Web unit suite | `corepack yarn workspace @restaurant-pos/web test` | **VERIFIED** — 387/389 pass; 2 pre-existing baseline failures |
| Offline queue/sync characterization | `vitest run tests/offline/...` | **VERIFIED** — 9/9 pass against Dexie |
| Offline POS E2E | `POS_WEB_BASE_URL=... POS_E2E_BASE_URL=... yarn test:offline` | **VERIFIED** — 3/3: offline order queued and synced once after reconnect; double-submit places exactly one order; two tabs queue and sync without duplicates (backend +2 exactly) |
| Critical POS E2E | `POS_WEB_BASE_URL=... POS_E2E_BASE_URL=... yarn test:pos` | **VERIFIED** — real order placed and persisted |

## Measured POS network traffic (SPA navigation to `/en/pos`)

`GET /api/menu-items` ×1 · `GET /api/floors` ×1 · `GET /api/customers` ×1 · `GET /api/payments/tax-configs` ×1 · `GET /api/branches` ×2 · `GET /api/kitchen/tickets` ×3 (dashboard polling) · `GET /api/auth/me` ×1 · `POST /api/auth/login` ×1.

Shared query keys eliminated duplicate menu/floors/customer/order fetches on navigation. A true before/after call count was not captured, so these are current values only.

## Bundle evidence

Largest raw chunks in `apps/web/.next/static/chunks`: 409 KB, 291 KB, 224 KB, 223 KB, 156 KB. No analyzer was added; these are raw file sizes, not gzipped. No before baseline exists.

## Known limitations

- **NOT VERIFIED** — full page refresh while offline: the app has no service worker, so a hard reload requires network. The offline E2E therefore simulates network failure within a loaded SPA (aborted POST + `navigator.onLine = false`), which is the supported offline path.
- **NOT VERIFIED** — two terminals updating the same table. The two-tab test verifies shared-outbox sync with Web Locks, but not same-table UI convergence.
- Race note: on later tabs sharing a context, the login form can remount during hydration and clear early fills; both E2E login helpers now wait for `networkidle` before filling.
- **NOT VERIFIED** — React Profiler re-render counts before/after `useShallow` selectors; lint/typecheck/build are the available regression gates.
- Auth tokens are memory-only, so a hard reload requires signing in again (one-time legacy tokens are adopted and erased).

## Still open from the mission

- Clickable diagnostics export for stuck outbox items (`exportOfflineDiagnostics()` is module-callable but has no UI path; adding a UI path would violate the no-UI-change rule).
- Backend-side `client_order_id` uniqueness is not needed: the existing `Idempotency-Key` replay store already prevents duplicates on retry.
