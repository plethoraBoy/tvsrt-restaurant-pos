# Skyview POS reconstruction verification — 2026-11-29

This record covers the Service Deck reconstruction pass. The earlier pass recorded in `docs/PRODUCTION_TRANSFORMATION_VERIFICATION.md` was rejected because page compositions remained visually unchanged; it is not used as evidence for this work.

## Design contract

- Created `docs/NEW-DESIGN-SYSTEM.md` before visual edits. It supersedes the older mobile Night Service direction; that historical document now points to the active contract.
- Added scoped `apps/web/src/app/service-deck.css`; public pages, print output, and theme-designer previews are outside the `.deck-shell` scope.
- Added `apps/web/src/components/deck/index.tsx` primitives. No UI framework dependency was added.
- Android tokens, NativeWind config, and global CSS now read from one Service Deck token set in `apps/mobile/src/theme/tokens.ts`.

## Web shell and Electron terminal

- Replaced the fixed sidebar with a horizontal command band, operations rail, contextual strip, and scrollable work surface in `apps/web/src/components/layout/AppLayout.tsx`.
- Desktop main process opens the localized POS route with `terminal=1` (`apps/desktop/src/main/window.ts`). The renderer honours the marker only when the Electron preload bridge is present (`apps/web/src/lib/desktopTerminal.ts`); a browser URL alone cannot hide the shell.
- Terminal mode keeps a compact command band with branch, business date, real printer state from the hardware bridge, and account/sign-out. It removes the operations rail, context strip, bottom rail, and navigation overlays.
- Login preserves the validated terminal marker for users with POS access, so an unauthenticated desktop start returns to `/pos?terminal=1` after sign-in.

## Page reconstruction

All thirteen major web routes were rebuilt: dashboard, orders, POS, kitchen, tables, menu, inventory, staff, audit, reports, settings, admin, and analytics. Layout evidence is recorded below.

All page work is presentation-only: hooks, API paths, query keys, permissions, validation, mutations, idempotency keys, export handlers, scroll targets, and test hooks are preserved.

Runtime data-shape fixes made during verification:

- `businessSummaryHeadline` / `businessSummaryMetrics` now tolerate partial analytics payloads instead of throwing on missing nested objects.
- `BusinessSummaryPanel` reads nested report sections through guarded local aliases.
- The admin role table defaults a missing `rolePerms` array to `[]`.
- Added `"0": "Unspecified"` / `"0": "குறிப்பிடப்படவில்லை"` to `orders.methods` in both locales; the local backend returns numeric `0` for one payment breakdown entry.
- Added a regression test for partial analytics payloads.

Android Service Deck changes cover the shell, dashboard, POS, products, orders, kitchen, tables, cart, payment summary, design-system primitives, tokens, and NativeWind config. PIN/kiosk login files were not modified.

## Commands and results

| Command | Result |
|---|---|
| `bun run test:web` (final) | 91 files, 431 tests passed, exit 0 |
| `bun run typecheck:web` (final) | Exit 0 |
| `bun run --filter @restaurant-pos/web lint` (final) | Exit 0 |
| `bun run build:web` (after runtime fixes) | Exit 0; 273 static pages generated |
| `bun run --filter @restaurant-pos/web test -- tests/reports/business-summary.test.ts` | 1 file, 5 tests passed, exit 0 |
| `bun run --filter @restaurant-pos/web test -- tests/layout/appLayout.test.tsx tests/auth/loginFlow.test.tsx` | 2 files, 13 tests passed, exit 0 |
| `bun run typecheck` in `apps/desktop` (final) | Exit 0 |
| `bun run test` in `apps/desktop` (final) | 19 files, 84 tests passed, exit 0 |
| `bun run prepare:web` in `apps/desktop` (final) | Copied Next.js standalone output into `resources/web` |
| `bun run build` in `apps/desktop` (final) | Built `dist/main/index.js` and `dist/preload/index.js`, exit 0 |

The Vite config emits a non-fatal `configLoader: 'native'` warning in the web and desktop suites.

A consolidated run with `build:web` executing in parallel with the desktop suite briefly failed `tests/web-loader.test.ts` because the build was rewriting `.next/standalone` while the test spawned that server. The isolated desktop rerun passed all 19 files / 84 tests; desktop `prepare:web` and `build` were then rerun after the web build completed.

## Browser evidence

- Old screenshots remain under `qa/alignment/before/**`.
- A local production build was served with `BACKEND_ORIGIN=http://127.0.0.1:4000`. Login with `admin@pos.com` / `password123` succeeded against the seeded local backend only.
- New captures are in `qa/alignment/after/deck/{width}/{theme}/`: 13 routes × 8 widths (320, 375, 430, 768, 1024, 1366, 1440, 1920) × light/dark = 208 screenshots.
- Every captured route had exactly one `.deck-shell`, zero `aside.sidebar` elements, the expected `data-theme-mode`, and no document-level horizontal overflow.
- At 1366px, a DOM geometry signature of the work-surface children produced 13 distinct layouts for 13 routes; no two major routes shared a layout signature.
- After the runtime fixes, the recurring browser errors were the local Socket.IO auth handshake, `GET /api/audit?take=500` returning HTTP 500, and later HTTP 429 responses caused by the rapid screenshot loop against the local backend. The undefined-data and missing-translation errors were no longer emitted.
- `qa/enterprise/qa-probe.mjs` could not run because `@playwright/test` is not resolvable from the repository root (`ERR_MODULE_NOT_FOUND`); the in-app browser and Playwright tools were used instead.
- The current model cannot consume screenshot pixels. Final aesthetic acceptance needs human visual sign-off of `qa/alignment/before/**` against `qa/alignment/after/deck/**`.

## Mobile verification

Executed from `apps/mobile` with the local binaries listed in `apps/mobile/AGENTS.md`:

| Command | Result |
|---|---|
| `node node_modules/typescript/bin/tsc --noEmit` | Exit 0, no output |
| `node node_modules/eslint/bin/eslint.js . --max-warnings=0` | Exit 0, no output |
| `node node_modules/vitest/vitest.mjs run --config tests/vitest.config.ts` | 34 files, 204 tests passed, exit 0 |
| `node node_modules/expo/bin/cli export --platform android --output-dir <temp> --clear` | 2367 modules, 6.6 MB Android `.hbc` bundle, exit 0 |
| `node node_modules/expo-doctor/bin/expo-doctor.js` | 16/20 checks passed, exit 1 |
| `git diff --check -- apps/mobile` | No whitespace errors; CRLF normalization warnings only |
| Static grep of `apps/mobile/src/**/*.ts*` | Colour literals only in `src/theme/tokens.ts`, the intended token source |

Root `package.json` still declares only `apps/web` and `packages/*` as Bun workspaces, so the filtered root command cannot target mobile. The local-binary commands above were used instead.

## Unresolved / not verified

- No valid production credentials: authenticated production login and `GET /auth/me` remain unverified. Production login with unknown credentials returned HTTP 500 `Database error.`; `/docs` returned 502.
- The sibling backend source is read-only from here; the reported `sub`/`role_id` middleware collision was not verified or fixed.
- `GET /api/audit?take=500` returns HTTP 500 on the local seeded backend. It is reported as a backend blocker, not masked in the UI.
- Real Electron hardware (printer, scanner, drawer) and a real Android device/emulator were not exercised.
- RNTL and browser mobile E2E were not run.
- Expo Doctor remains red: no lock file, local EAS CLI, missing `expo-font` / `expo-linking` peer dependencies, and cached CLI expecting Expo `~58.1.0` while the app pins `58.0.26`.
- Lower-priority native checkout, settings, inventory, and reports screens were not restyled in this slice.
