# Mobile rebuild decisions

Autonomous execution log. Each significant decision is recorded with its reason.
No approval gates were used.

## Branch

- Created `feat/native-pos-rebuild` from `main` before any source changes.
- Reason: satisfy the non-negotiable rule that work must not be committed to `main`.

## Phase 0 baseline (recorded 2026-11-26)

| Check | Result |
| --- | --- |
| Branch | `feat/native-pos-rebuild`, clean tree |
| `yarn workspace @restaurant-pos/mobile typecheck` | PASS |
| `yarn workspace @restaurant-pos/mobile lint` | PASS |
| `yarn workspace @restaurant-pos/mobile test` | PASS — 27 files / 167 tests |
| `yarn workspace @restaurant-pos/mobile doctor` | PASS — 20/20 checks |
| Metro bundle export (`yarn workspace @restaurant-pos/mobile build`) | PASS — `dist/_expo/static/js/android/entry-*.hbc`, ~6.6MB |
| Existing release APK build (prior phase, same tree) | `BUILD SUCCESSFUL` — `dist-apk/skyview-pos-1.0.0.apk` |

## Legacy UI removal

- Decision: deleted legacy routes (`index`, `sign-in`, `access-denied`, dashboard,
  kitchen, menu, tables, customers, inventory, staff, notifications,
  order-detail, more) and the legacy component suites (`ui.tsx`, `kit.tsx`,
  `designSystem.tsx`, `Dropdown.tsx`, root `NumericKeypad.tsx`,
  `SyncBanner.tsx`).
- Reason: the active shell never renders those routes, and keeping three
  styling systems violates the single-design-system requirement. Logic that
  must survive is already present in `src/features/*`, `src/lib/*` and the
  Zustand stores mapped in the architecture audit.
- Decision: removed the duplicate legacy `ToastProvider`; only the design-system
  provider remains mounted.
- Reason: one toast queue prevents conflicting feedback state.

## No new dependencies

- Decision: do not install or upgrade runtime dependencies.
- Reason: Expo 58, React Native 0.88, NativeWind 4, TanStack Query 5, Zustand 5,
  FlashList, Expo Router, secure-store, SQLite and expo-network are already
  installed and cover the required functionality. Adding animation, icon,
  storage or socket packages would violate the "no unnecessary dependency"
  constraint and increase build risk.

## Styling

- Decision: NativeWind `className` is the only styling system for rebuilt screens.
- Reason: requirement 2.3 and to eliminate the existing three-layer styling
  conflict (`design-system/`, `ui.tsx`, `kit.tsx`/`designSystem.tsx`).
- Inline `style` is permitted only for values NativeWind cannot express:
  animated transforms, safe-area insets, dynamic widths and theme CSS variables.

## Navigation

- Decision: keep Expo Router and the existing route groups; add no second
  navigation library.
- Reason: React Navigation/Expo Router is already the app's navigation system;
  rebuilding the navigator would risk breaking auth and deep links without
  adding user value.

## State management

- Decision: keep TanStack Query for all server data and Zustand for client/UI
  state (cart, drafts, sheets, offline queue metadata).
- Reason: existing architecture already follows this split; duplicating server
  data into Zustand would create conflicting sources of truth.

## Realtime dependency

- Decision: added `socket.io-client@^4.8.4` to the mobile workspace.
- Reason: Phase 6 requires consuming the backend's existing Socket.IO rooms and
  events. The package was already installed at the workspace root by the web
  app and locked, so no new package download or version was introduced; this
  only declares the dependency explicitly for the native bundle.

## Component render tests

- Decision: did not add Jest, `react-test-renderer` or React Native Testing
  Library in this run; verification uses the repository's existing Vitest
  source/pure-logic suite.
- Reason: none of those packages are installed, and adding a second test runner
  plus a React Native renderer would be a large, unrelated toolchain change.
  Native component rendering is therefore NOT VERIFIED and is listed in the
  manual device checklist.

## Footer navigation and PIN session fixes

- Decision: replaced the long scrollable POS tab bar with the five-item footer
  (Home, Cart, Products, Profile, Settings) requested by the owner.
- Reason: owner-provided design reference; a dense 11-tab bar is not a mobile
  footer. Operational modules remain reachable from Profile, and the Cart tab
  reuses the existing Sell cart sheet instead of duplicating cart logic.
- Decision: `AccessProvider` now prefers grants from `useSessionStore` when a PIN
  session is active, and `SessionStore` applies the configured server URL to both
  paired and legacy API clients.
- Reason: PIN login stores grants and connection details in the new session store
  only; legacy screens previously saw `0 permissions` and an old server origin,
  producing "Couldn't load tables" despite a valid super-admin session.

## Device verification

- Decision: treat all hardware-dependent behavior as NOT VERIFIED in this run.
- Reason: autonomous instructions state no device is connected and forbid
  relying on device testing. Haptics, printing, Bluetooth, real device gestures,
  tablet rendering and measured frame rates cannot be proven in the terminal.

## Backend and data safety

- Decision: no backend code, API contracts or Prisma schema changes.
- Reason: explicit non-negotiable rule; the backend is authoritative.
- Decision: never fabricate payment success, PIN provisioning, PSP responses or
  printer capability.
- Reason: explicit rule and production safety.
