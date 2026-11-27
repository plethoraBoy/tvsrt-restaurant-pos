# Mobile rebuild progress log

Autonomous run — no approval gates. Commands are executed continuously and
results are appended here.

## Phase 0 — Project inspection

- [x] Created branch `feat/native-pos-rebuild` from `main`.
- [x] Confirmed clean working tree before changes.
- [x] Recorded installed package versions from `apps/mobile/package.json`.
- [x] Baseline typecheck: PASS.
- [x] Baseline lint: PASS.
- [x] Baseline tests: PASS, 27 files / 167 tests.
- [x] Baseline expo-doctor: PASS, 20/20 checks.
- [x] Baseline Metro bundle export: PASS, Android Hermes bundle ~6.6MB.
- [x] Launched read-only exploration of web features and mobile UI replacement map.

## Phase 1 — Audit and design direction

- [x] Updated `docs/mobile-architecture-audit.md` with autonomous execution mode,
      current baseline, and the full existing-UI replacement plan.
- [x] Created `docs/mobile-design-direction.md` — Night Service concept, full
      colour/type/spacing/radius/elevation/icon/component/motion system, and
      phone/tablet layouts for every required screen.

## Phase 2 — Native design system

- [x] Rewrote `tailwind.config.js`, `global.css`, `src/theme/tokens.ts` and
      `src/theme/vars.ts` with the Night Service palette, type scale, radii and
      elevation.
- [x] Rebuilt `Button`, `Input`, `AppShell`, `EmptyState`, `ProductCard`,
      `CartItemRow`, `SearchBar`, `Toast`, `BottomSheet` and `AppErrorBoundary`
      on the new visual language; icon colours use the literal-value helper.
- [x] Removed 13 legacy screens and 6 legacy component files so NativeWind is
      the only styling system for shipped screens.
- [x] Updated source-level tests for the new tokens and removed legacy files.
- [x] Typecheck PASS, lint PASS, tests PASS (27 files / 171 tests).

## Phase 3 — Navigation and screen rebuild

- [x] Auth connect/login rebuilt in Night Service visual language.
- [x] POS shell replaced local tab state with URL-synced Expo Router tabs and
      added Dashboard/Home plus Tables, Kitchen, Customers and Inventory tabs.
- [x] `APP_ROUTES` and `SCREEN_PERMISSIONS` extended for all shipped screens.
- [x] POS/cart/checkout rebuilt; double-submit fixed and fake walk-in customer
      attachment removed.
- [x] Orders, Products, Reports, Settings and Shift screens rebuilt with the
      new visual language, layout-matched skeletons and accessible states;
      logic and permissions preserved.
- [ ] Missing feature screens workstream in progress.

## Phase 4 — Reactive state management

- [x] Confirmed TanStack Query owns server data and Zustand owns cart/draft/UI state.
- [x] Added `src/features/offline/conflictPresentation.ts` and tests for
      pending/syncing/failed/conflict states.
- [x] Added source-level tests for realtime cache invalidation.

## Phase 5 — Offline and synchronization

- [x] SQLite outbox already preserves `clientId` and idempotency keys; added a
      shared conflict presentation model with explicit review/retry actions.
- [x] Verified no auth token or password is written to insecure storage by the
      new code.
- [ ] Device-level airplane-mode replay remains NOT VERIFIED without a device.

## Phase 6 — Realtime

- [x] Declared `socket.io-client@^4.8.4` in the mobile workspace (already present
      in the lockfile via the web app).
- [x] Added `src/features/realtime/socket.ts` using backend rooms `join:branch`
      and `join:kitchen` and the current JWT/pairing credentials.
- [x] Added `RealtimeProvider` that invalidates the exact order, kitchen, menu
      and report query caches on backend events; no server data is copied into
      Zustand.
- [x] Mounted the provider in `AppProviders`.
- [ ] Device-level realtime latency/reconnect behavior remains NOT VERIFIED.

## Post-merge fixes

- [x] Restored a session-aware root route to fix `skyview-pos:///` unmatched route.
- [x] Replaced the scrollable POS tab bar with the requested five-item footer:
      Home, Cart, Products, Profile, Settings.
- [x] Mirrored PIN-session grants into `AccessProvider` so super-admin permissions
      are no longer reported as 0.
- [x] Applied the configured server URL to both paired and legacy API clients so
      Tables and other legacy-hook screens use the current backend.
- [x] Typecheck PASS, lint PASS, tests PASS (30 files / 184 tests).

## Phase 7 — Final verification

- [x] Typecheck PASS; lint PASS; tests PASS (29 files / 178 tests).
- [x] expo-doctor PASS, 20/20 checks.
- [x] Metro bundle export PASS (Android Hermes bundle ~6.6MB).
- [x] Release APK `BUILD SUCCESSFUL`, 43,005,909 bytes.
- [x] APK bundle contains rebuilt strings (`Sign out?`, `Sync status`,
      `Review conflict`, `join:kitchen`, `Print via desktop`).
- [x] Removed 19 legacy route/component files and 8,160 lines of legacy UI.
- [x] No `StyleSheet.create` or `useAppTheme().colors/radii/spacing` remains in
      `apps/mobile/src`.
- [x] Working tree clean on `feat/native-pos-rebuild`; `main` untouched.
