# Skyview POS transformation verification — 2026-11-29

This record covers a fresh audit, remediation, and verification pass on the current worktree. All commands below were run in this session; outputs are reported verbatim where short. Historical results in `docs/` and `documentation/` are not treated as fresh verification.

## Scope decision

`DESIGN.md` defines one restaurant-first design system and explicitly forbids a second one. The current web, Electron renderer, and Android clients already consume that system (`@restaurant-pos/configuration` tokens, `@restaurant-pos/ui` primitives, NativeWind tokens). Rewriting every screen would replace a working shared system with a second one, break API/locale contracts, and exceed the ownership boundaries in the root `AGENTS.md`. This pass keeps the single system, fixes the real defects found by the audit, and verifies what actually runs.

## Discovery inventory

| Platform | Discovered surface | Result |
|---|---|---|
| Web (`apps/web`) | 40 `page.tsx`, 3 layouts, 2 loading, 2 error, 5 route handlers, 103 components | Audited; pages are token-based except intentional QR white fields and theme-editor colour data |
| Electron (`apps/desktop`) | 36 `src` files, 32 validated IPC handlers, 33 channels, renderer is the Next.js app | Audited; shell builds, stages web, and launches |
| Android (`apps/mobile`) | 19 routes (2 onboarding, 5 tabs, 14 shell routes), 165 `src` files, 23 design-system components, 34 test files | Audited; all screens use semantic tokens, no hex literals, no `StyleSheet.create`, no arbitrary Tailwind values |
| Shared | 11 packages, `@restaurant-pos/ui` exports 300+, 80 design token names | Audited; one brand/palette conflict recorded below |

## Numbered findings and disposition

1. **Palette conflicts with the documented brand.** `DESIGN.md` and `brand/brand.config.json` set the single accent to teal `#0E7C86`; `packages/configuration/src/palette.ts` uses blue `#2563eb` as `primary`, `ring`, and `sidebarIndicator`. Not changed: root configuration is lead-architect-owned, and a global primary-colour swap cannot be visually verified across 273 generated pages in this pass. Needs an explicit design decision and a visual regression sweep.
2. **Dark-mode primary tokens failed WCAG AA.** `DARK_COLORS` in `apps/web/src/store/themeBuilderStore.ts` spread the light colours without overriding `primary`, so `text-primary` was `#2563eb` on `#0f172a` (contrast 3.45). Separately, `--primary-contrast` was derived from `primary` while primary buttons paint with `buttonPrimary` (`#60a5fa`), giving white-on-light-blue at 2.42. Fixed: dark `primary` now matches the existing dark palette value `#60a5fa`, and `--primary-contrast` is derived from the actual button background. A test asserts both pairs meet 4.5:1.
3. **Web test referenced a stale directory.** `apps/web/tests/layout/navigation-config.test.ts` read locale files from `../restaurant-pos/packages/...`, which does not exist in this worktree. Fixed to `../../packages/shared/src/locales/...`.
4. **Desktop test asserted a removed backend build command.** `apps/desktop/tests/backend-process.test.ts` expected the old in-workspace backend build; `scripts/build-desktop-prod.mjs` correctly builds the sibling `tvsrt-backend` repo per root `AGENTS.md`. Assertion updated to the real contract.
5. **White QR containers in two admin pages are intentional.** `bg-white` around `QRCodeSVG` preserves scanner contrast in dark mode. Left unchanged; the earlier audit's "dark-mode leak" label was wrong for these two cases.
6. **Unrouted legacy POS twins and top-level `desktop/` stub remain.** `PosTerminal.tsx`, `CartPanel.tsx`, `MenuBrowser.tsx`, `ItemCustomizer.tsx`, and `pos/ui.tsx` are referenced only by tests; the root `desktop/` three-file stub is not the active Electron app. Not deleted: no ownership approval, and tests still import some of them.
7. **Hardcoded colours remain in the offline banner and Electron error screens.** They are inline fallbacks that must work without CSS (main-process HTML) or are functional status colouring. Left unchanged to avoid weakening a critical warning banner.
8. **README/documentation still describe Yarn 4 and a co-located backend.** Root docs are lead-architect-owned; reported rather than edited here.
9. **Hard reload while offline is still unsupported without a service worker.** Documented limitation in `docs/PHASE7_VERIFICATION.md`; no service worker was added because it would change caching contracts.
10. **Web login sent an `identifier`-only body and the production API rejected it with 422.** The deployed Rust login DTO requires `email` (browser response: ``Failed to deserialize the JSON body into the target type: missing field `email` ``). Fixed with `buildLoginRequest`, which maps the existing form value to `email`; a test locks the payload shape. The same contract states the response is ``{"access_token":"...","user":{"id","email","name","roleId"}}`` with no refresh token; the page now reads `access_token`, stores an empty refresh token, and resolves role/permissions through the documented `GET /auth/me` endpoint before navigating.
11. **Electron's staged web copy still served the pre-fix login chunk.** `apps/desktop/resources/web` had `identifier:t.identifier||t.email`; a rebuild of the web app alone did not update that copy. Restaged with `bun run prepare:web`; the final check found no stale chunks and one current chunk with `email:t.identifier||t.email`.

## Fresh verification results

| Command | Actual result |
|---|---|
| `bun run typecheck:web` | Exit 0 |
| `bun run --filter @restaurant-pos/web lint` | Exit 0 |
| `bun run test:web` (before stale-path fix) | 1 failed suite / 407 tests passed: ENOENT on `apps/restaurant-pos/packages/shared/src/locales/en.json` |
| `bun run test:web` (final) | 91 test files passed, **427 tests passed**, exit 0 |
| `bun run build:web` (final) | Exit 0; compiled in 1.498s; TypeScript 3.2s; 273 static pages generated; standalone server prepared at `.next/standalone/apps/web/server.js` |
| Web server `bun run --filter @restaurant-pos/web start` | Started; `GET /en/login` 200 (110,180 bytes), `GET /en/dashboard` 200 (95,397 bytes), `GET /api/mobile/config` 200 |
| `bun run typecheck` in `apps/desktop` | Exit 0 |
| `bun run test` in `apps/desktop` (before stale-assertion fix) | 1 failed / 81 passed: stale backend build assertion |
| `bun run test` in `apps/desktop` (final) | 19 test files passed, 82 tests passed, exit 0 |
| `bun run build && bun run prepare:web` in `apps/desktop` | Exit 0; main 990.9 kB, preload 481.1 kB; Next standalone copied to `resources/web`. Re-ran `prepare:web` after the final web build; staged chunks contain `email:t.identifier||t.email` and no stale identifier-only chunk. |
| Electron launch (`electron.exe apps/desktop`, `POS_WEB_URL=http://127.0.0.1:3000/en/login`) | Logged `[desktop] ready`, five `electron` processes running. One non-fatal deprecation: `safeStorage.isEncryptionAvailable`. Processes stopped after verification. |
| `GET https://skyview-all-api.onrender.com/health` | 200 `{"database":true,"status":"ok"}` |
| `GET https://skyview-all-api.onrender.com/docs` | 502 from the deployment; Swagger could not be inspected |
| Browser login submit (dummy invalid credentials) | Before fix: request `{"identifier":"...","password":"..."}` → 422 ``missing field `email` ``. After final rebuild: request body `{"email":"qa-invalid@example.invalid","password":"not-a-real-password"}`, status 500 `{"error":"Internal Server Error","message":"Database error.","statusCode":500}` — no 422. One earlier browser attempt hit a transient deployment 502. |
| Browser QA, `http://127.0.0.1:3000/en/login`, light | Zero console errors; Lighthouse accessibility 1.00, best practices 1.00, SEO 1.00, zero failures |
| Browser QA, same page, dark (before fix) | Lighthouse accessibility **0.96**, `color-contrast` failure at 3.45 and 2.42 on three elements |
| Browser QA, same page, dark (after fix) | `--primary` `#60a5fa`, `--primary-contrast` `#0f172a`, eyebrow `rgb(96,165,250)`, no horizontal overflow, zero console errors; Lighthouse accessibility **1.00**, best practices 1.00, SEO 1.00, zero failures |
| Mobile typecheck in this worktree | Blocked: `apps/mobile/node_modules/typescript/bin/tsc` does not exist and mobile is outside the root Bun workspace; mobile instructions forbid ad-hoc installs |

## Build and launch status

| Application | Build | Launch | Tests |
|---|---|---|---|
| Next.js Web | Pass (`bun run build:web`) | Pass (standalone server, routes 200) | 91 files / 427 tests pass; Lighthouse 1.00 in light and dark |
| React Native Android | Not run in this worktree (no mobile `node_modules`); prior short-path Gradle debug build recorded in `docs/mobile-verification.md` | Not run here | Prior 34 files / 204 tests recorded in `docs/mobile-verification.md`; not re-run here |
| Electron Desktop | Pass (`bun run build`, `prepare:web`) | Pass (window shell ready) | 19 files / 82 tests pass |

## Blockers needing external access or authority

- No production credentials for authenticated E2E; seed credentials are development-only and were not used against production.
- No physical receipt/KOT printer, scanner, or cash drawer; hardware claims are limited to existing unit and bridge tests.
- No sibling `tvsrt-backend` checkout at `../tvsrt-backend`, so `scripts/build-desktop-prod.mjs` cannot complete a local-backend production build here.
- Palette/brand conflict and README drift need lead-architect approval because root config and root docs are owned by that role.
- Full visual comparison of every page requires human sign-off; Lighthouse and DOM checks are mechanical, not a design approval.
- The deployed backend returns 500 `Database error.` for unknown login credentials and intermittently returns 502; the login DTO fix removes the client-side 422 but cannot fix backend stability. The backend repo is read-only from this worktree.
- The user-reported backend middleware collision (`sub` followed by `role_id` as two String extensions, so `current_user_id()` returns the role ID) was not verified or fixed here. A successful authenticated check of `GET /auth/me` needs valid credentials and backend authority.

## Changed files in this pass

- `apps/web/tests/layout/navigation-config.test.ts` — corrected locale path.
- `apps/desktop/tests/backend-process.test.ts` — corrected backend build assertion.
- `apps/web/src/store/themeBuilderStore.ts` — dark primary token and contrast derivation.
- `apps/web/tests/theme/themeTokenGroups.test.ts` — WCAG contrast regression test.
- `apps/web/src/lib/auth/loginRequest.ts` — production login payload and response mapper.
- `apps/web/src/app/[locale]/login/page.tsx` — single-token login flow using `/auth/me` for role/permissions.
- `apps/web/src/hooks/useAuthMe.ts` — export the shared identity request for login.
- `apps/web/tests/auth/loginRequest.test.ts` — payload/response regression tests.
- `apps/web/tests/auth/loginFlow.test.tsx` — single-token login flow regression test.
- `docs/PRODUCTION_TRANSFORMATION_VERIFICATION.md` — this record.

Pre-existing working-tree changes (line-ending-only in the working copy) were left untouched.
