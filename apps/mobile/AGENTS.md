# Mobile workstream instructions

Read `../../DESIGN.md` and `docs/mobile-design-direction.md` before any UI or visual work. `parity-spec.md` and `parity-matrix.md` define the web behavior that must be preserved. Web logic in `apps/web` and `packages/` is the source of truth; do not change behavior in this workstream. The only shared-package edit allowed here is adding `mobile.*` copy to `packages/shared/src/locales/en.json` and `ta.json` so native screens use the same catalog.

## Stack

Expo 58 / React Native 0.88 / React 19 / Expo Router / NativeWind 4.2.7 / TanStack Query / Zustand / FlashList / Socket.IO. Workspace packages are consumed from `packages/` through their package names, not copied.

## Commands

The requested command set is Yarn only: `yarn tsc --noEmit`, `yarn eslint . --max-warnings=0`, `yarn jest --ci`, `yarn dlx expo-doctor`, `yarn expo export --platform android`. This repository currently pins Bun 1.4.5 in the root `package.json` and has no `yarn.lock`, so those commands cannot run yet. Until that ownership conflict is resolved, run the existing local binaries directly without installing anything:

- `node node_modules/typescript/bin/tsc --noEmit`
- `node node_modules/eslint/bin/eslint.js . --max-warnings=0`
- `node node_modules/vitest/vitest.mjs run --config tests/vitest.config.ts`
- `node node_modules/expo-doctor/bin/expo-doctor.js`
- `node node_modules/expo/bin/cli export --platform android --output-dir <dir> --clear`

Report actual command output. Do not claim a check passed on assumption. RNTL is not installed; browser/RNTL E2E is blocked until the package-manager conflict is resolved.

## Native builds

`plugins/withAndroidBuildFixes.js` makes the Hermes command relative, pins CMake 3.31.6 for the app and native libraries, and removes the Worklets source-globs loop. Generated `android/` stays git-ignored. On this Windows host a spaced workspace path still breaks generated prefab scripts, so the verified build ran from a short-path copy with JDK 17 and `NODE_PATH` pointed at the Bun hoist; see `docs/mobile-verification.md`.

## Design system

One system only. Semantic tokens live in `src/theme/tokens.ts`, `src/theme/vars.ts`, `tailwind.config.js` and `global.css`. No hardcoded hex values, arbitrary Tailwind values, gradients, glows, blobs or emoji icons in components. Use `src/components/design-system` before creating any new component. Keep 44px minimum touch targets, safe-area insets, visible labels, accessible names on icon-only controls, and equal English/Tamil treatment from `packages/shared/src/locales`.

## Ported logic

Behavior shared with web is imported from `@restaurant-pos/*` packages or mirrored in these modules, each carrying a source-file header comment:

- `src/features/kitchen/hooks.ts`
- `src/features/tables/hooks.ts`
- `src/features/inventory/hooks.ts`
- `src/features/customers/hooks.ts`
- `src/features/sell/cart.ts`
- `src/features/checkout/CheckoutScreen.tsx`
- `src/features/offline/**`
- `src/lib/api/**`, `src/lib/money.ts`, `src/lib/paymentAmount.ts`, `src/lib/paymentIdempotency.ts`

Changes to money, auth, permissions, offline sync or API contracts require a small test in `tests/` in the same change.

## Scope

Android is role-scoped by `DESIGN.md`. Web-only administration surfaces listed as platform excluded in `parity-matrix.md` must stay inaccessible, not partially recreated. Keep API contracts, database records and deployment env names unchanged unless a migration is explicitly approved.
