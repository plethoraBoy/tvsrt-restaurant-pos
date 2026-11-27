# Restaurant POS Development Checklist

This checklist is the source of truth for the phased rebuild. A phase is complete only when the
implementation is connected, runnable, and verified with a build, test, API, or browser check.
An unchecked item is not claimed as complete, even when related code exists.

## Verification summary

Last verified on 2026-11-21:

- `yarn install` — passed.
- `yarn typecheck` — passed.
- `yarn test` — passed (business-logic 10, validation 4, backend 24).
- `yarn build` — passed.
- `yarn workspace @restaurant-pos/tests test:workflow` with
  `POS_E2E_BASE_URL=http://127.0.0.1:4000` and the backend running — passed (1 test).
- `yarn workspace @restaurant-pos/web start` — `/en/login` 200, hashed static
  asset 200, `/api/auth/me` proxied to the backend and returned 401 without a token.
- `yarn workspace @restaurant-pos/desktop build:win` — Windows NSIS installers
  built; packaged `resources/web` contains the nested standalone server plus `.next/static` and
  `public`.
- `yarn workspace @restaurant-pos/mobile build` — Android `expo export` passed;
  `typecheck`, `lint`, `doctor` (20/20), and the 160-key i18n audit passed earlier.
- Outer repository `git status --short` shows only `?? restaurant-pos/`; no existing website file
  was modified.

Harmless `ContextUtils` warnings appear when Nest tests run through `tsx`; production `tsc` output
emits decorator metadata and does not produce those warnings.

## Phase 1 – Repository inspection and isolated POS folder

- [x] Inspected the existing repository.
- [x] Confirmed the existing website lives at the repository root (`app/`, `components/`, `lib/`, `public/`).
- [x] Confirmed only `restaurant-pos/` is untracked; no existing website file was modified.
- [x] Preserved existing website dependencies and configuration files.
- [x] Created/verified the isolated `restaurant-pos/` boundary.

## Phase 2 – Monorepo initialization and Next.js configuration

- [x] Added root `package.json` with isolated workspace scripts.
- [x] Defined Yarn workspaces for apps, packages, backend, and tests in the root `package.json`,
      with dependencies locked in `yarn.lock`.
- [x] Added root `.gitignore` for all POS build artifacts and secrets.
- [x] Moved `frontend-next/` to `apps/web/`.
- [x] Moved `mobile/` to `apps/mobile/`.
- [x] Moved `desktop/` to `apps/desktop/`.
- [x] Renamed backend package to `@restaurant-pos/backend`.
- [x] Added shared package skeletons (`ui`, `shared`, `api-client`, `validation`, `business-logic`, `types`, `configuration`).
- [x] Verified web build and backend tests after the move.
- [x] Aligned Next.js 16 with `src/app/[locale]`, `src/proxy.ts`, and `src/i18n/{routing,navigation,request}.ts`.

## Phase 3 – Tailwind CSS v4 and premium design system

- [x] Verified Next.js 16 Tailwind v4 integration (`@import "tailwindcss"` + `@tailwindcss/postcss`).
- [x] Consolidated design tokens in `@restaurant-pos/configuration`.
- [x] Built reusable UI primitives in `@restaurant-pos/ui`.
- [x] Remove remaining duplicated utility classes from representative app pages.
- [x] Add a complete dialog, sheet, toast, tooltip, skeleton, and confirmation pattern set.

## Phase 4 – Backend architecture and database schema

- [x] Existing Express/Prisma API and seed data are functional on SQLite.
- [x] Added NestJS modular application shell with Express adapter.
- [x] Ported modules into NestJS controllers/services/providers.
- [x] Converted financial fields to Prisma `Decimal`.
- [x] Added PostgreSQL provider configuration and SQLite dev/test adapter.
- [x] Added indexes, constraints, soft-delete fields, and audit history.
- [x] Added Swagger/OpenAPI documentation at `/docs`.
- [x] Verified `/health`, `/api/auth/login`, `/api/reports/dashboard`, and `/docs` against the running app.

## Phase 5 – Authentication and role permissions

- [x] Login endpoint, JWT access token, seeded users/roles.
- [x] Refresh-token rotation with persisted token hashes and family revocation on reuse.
- [x] Permission guards on sensitive operations.
- [x] Rate limiting and audit log on auth events.
- [x] Verified auth and permissions through backend tests.

## Phase 6 – Dashboard and navigation

- [x] Dashboard reads `/api/reports/dashboard` from the backend.
- [x] Login flow verified against the seeded admin user.
- [x] Verified hydration and browser console are clean after the web move.
- [x] Dashboard cards/chart read real backend data.
- [x] Add the remaining date/branch/category filters, pagination, and comparative analytics.

## Phase 7 – Menu management

- [x] Menu list/create/edit/delete API and admin screen exist.
- [x] Variants, add-on groups, add-ons, tax rate, station, and availability are in the schema/API.
- [x] Add scheduling, branch pricing, CSV import/export, and image metadata endpoints/UI.
- [x] Add a complete variant/add-on editor to the admin screen.

## Phase 8 – POS terminal and cart

- [x] POS terminal with categories, product grid, cart, search, order types, and discount/tax calculation exists.
- [x] Mutations use the api-client idempotency key, preventing duplicate submission retries.
- [x] Add a customization editor and durable hold/resume drafts.
- [x] Add dedicated touch layouts and accessible large-control states.

## Phase 9 – Table and floor management

- [x] Floors, tables, statuses, and APIs exist.
- [x] Add drag-and-drop floor editor.
- [x] Add merge/transfer, split billing, and multiple orders per table.

## Phase 10 – Order processing and real-time KDS

- [x] Orders, kitchen tickets, and Socket.IO events exist (`order:new`, `order:updated`, `ticket:updated`).
- [x] Verified login → order → kitchen status → bill → payment → inventory → analytics through the
      gated workflow test.
- [x] Item-level kitchen status updates exist in the API.
- [ ] Verify live multi-client kitchen synchronization in a browser test.
- [x] Add station filtering UI, timers, delayed/priority indicators, and audible alerts.

## Phase 11 – GST billing and payments

- [x] Tax config, invoice, payment, and refund endpoints exist.
- [x] GST rules are decimal-safe; inclusive/exclusive pricing and CGST/SGST/IGST are covered by
      business-logic and backend tests.
- [x] Per-item tax rate and branch-scoped tax configuration are in the schema/API.
- [x] Payments use `Idempotency-Key`; refunds require `payments.refund`.
- [x] Automatic stock reversal is idempotent on cancellation and full refund, with regression tests.
- [x] Add PDF/A4/58mm/80mm receipts and WhatsApp share links.
- [ ] Add true split payments and a partial-payment UI; split plans currently record method/reference metadata only.
- [x] Add refund idempotency at the HTTP contract level in both Nest and Express adapters.

## Phase 12 – Inventory and recipe management

- [x] Ingredients, inventory, suppliers, purchase orders, recipes, and stock adjustments exist.
- [x] Verified automatic stock deduction on order creation and reversal on cancellation/refund.
- [x] Verified repeated cancellation/full refund cannot double-credit stock.
- [x] Add expiry/batch tracking, usage ledger, low-stock alerts, and migration SQL for SQLite/PostgreSQL.
- [x] Add purchase-order receiving UI and supplier performance reports.

## Phase 13 – Customer and staff management

- [x] Customer, staff, role, shift, attendance, feedback, and loyalty APIs exist.
- [x] Staff and inventory report endpoints read database records.
- [x] Add loyalty redemption UI, customer feedback capture, clock-in/out UI, and performance reports.

## Phase 14 – Reports and analytics

- [x] Dashboard, sales, inventory, and staff report endpoints exist.
- [x] Reports read real database records; no demo-only reporting path is used in production mode.
- [x] Add all required report types, filters, pagination, and CSV/Excel/PDF exports.

## Phase 15 – English and Tamil internationalization

- [x] Configured `next-intl` with `en`/`ta` routing in `apps/web`.
- [x] Moved dictionaries into `@restaurant-pos/shared/src/locales`.
- [x] Audited web and mobile locale catalogs (160 keys each).
- [x] Browser-verified English ↔ Tamil switching and translated dashboard content.
- [x] Add embedded Tamil receipt fonts, Unicode thermal output, and a fallback note when fonts are unavailable.
- [x] Complete a visible-string audit across desktop shell UI and all newly added screens.

## Phase 16 – Light, Dark, and System appearance modes

- [x] Replaced multi-theme store with exactly `light`, `dark`, `system`.
- [x] Added inline no-flash boot script and system change listener on web.
- [x] Browser-verified persistence, reload behavior, system resolution, and clean console on web.
- [x] Mobile and desktop honor the same three-mode contract in configuration and typecheck/build.
- [ ] Verify mobile and desktop appearance visually on a device/runtime.

## Phase 17 – React Native mobile application

- [x] Expo Router app moved to `apps/mobile` with native screens.
- [x] Dashboard, POS, tables, orders, kitchen, payments, customers, inventory, staff, notifications,
      and offline queue screens implemented.
- [x] TanStack Query, Zustand, SecureStore, SQLite offline queue, NativeWind 4, EN/TA, and three-mode
      appearance integrated.
- [x] `typecheck`, `lint`, `doctor` (20/20), i18n audit, and Android `expo export` passed.
- [ ] Run EAS development/preview/production builds.
- [ ] Run on an Android emulator, iOS simulator, or physical device.

## Phase 18 – Electron desktop application

- [x] Electron app moved to `apps/desktop` with context isolation and a validated IPC allowlist.
- [x] Hardware bridge, offline queue, sync engine, updater, secure storage, and startup config exist.
- [x] Windows NSIS installers built from the real bundled Next.js standalone output.
- [x] Packaged `resources/web` verified for nested standalone server, static assets, and public assets.
- [x] `typecheck`, desktop unit tests (15), and main/preload build passed.
- [ ] Build and smoke-test macOS targets on macOS.
- [ ] Build and smoke-test Linux targets on Linux.
- [ ] Run the packaged Windows app against a live backend.

## Phase 19 – Offline-first architecture

- [x] Shared `OfflineOperation` contract with stable IDs and idempotency keys.
- [x] Mobile SQLite queue and desktop main-process local cache exist.
- [x] Api-client sends `Idempotency-Key` on mutations.
- [x] Replace the web `localStorage` queue with the documented IndexedDB queue.
- [x] Add retry/backoff, conflict resolution, sync status UI, and duplicate-prevention tests across
      all three platforms.

## Phase 20 – Hardware integrations

- [x] Implement one independent hardware abstraction layer shared by web, mobile, and desktop.
- [x] Add 58mm/80mm, USB/Bluetooth/network printer, scanner, cash drawer, customer display, and
      kitchen printer adapters with graceful failure.
- [x] Add hardware unit-test matrix and device compatibility documentation; real-device verification remains environment-dependent.

## Phase 21 – Security and performance optimization

- [x] Helmet, CORS, rate limiting, bcrypt, JWT, and validation exist in the backend.
- [x] RBAC decorators/guards and refresh-token family revocation are covered by tests.
- [x] Add CSP, dependency audit, least-privilege review, DB backup script, query optimization, and
      route-level code splitting.
- [ ] Run a production security scan and resolve high/critical findings.

## Phase 22 – Automated testing and bug fixing

- [x] Shared business-logic tests pass (10).
- [x] Validation tests pass (4).
- [x] Backend tests pass (24), covering money/GST, API routes, permissions, idempotency, auth rotation,
      order deduction, cancellation reversal, payments, and full-refund reversal.
- [x] Desktop unit tests pass (15), including localized offline error-page rendering.
- [x] Complete login → order → kitchen → bill → payment → inventory → analytics workflow test passed
      against the live Express gateway and mounted Nest domain API.
- [x] Add offline sync, hardware, and PDF receipt unit tests; real-device checks remain environment-dependent.
- [ ] Add a browser-driven multi-client KDS synchronization test.

## Phase 23 – Production builds and documentation

- [x] Production web/backend builds pass.
- [x] Web standalone server start verified with HTTP and static asset checks.
- [x] Windows desktop installers built and inspected.
- [x] Android Expo export produced.
- [x] API, database, installation, startup, build, offline, and release documentation reconciled with
      the implemented contract.
- [x] Existing website remains untouched; outer git status contains only `restaurant-pos/`.
- [ ] Execute PostgreSQL migrations and seed against a real PostgreSQL 15+ instance.
- [ ] Build macOS/Linux desktop installers and EAS Android/iOS artifacts.
- [ ] Complete the remaining unchecked items before calling the ecosystem production-complete.

## Workflow test command

The workflow test is skipped unless a live API base URL is provided:

```bash
# Terminal 1
yarn workspace @restaurant-pos/backend start

# Terminal 2
POS_E2E_BASE_URL=http://127.0.0.1:4000 yarn workspace @restaurant-pos/tests test:workflow
```

Demo credentials are `admin@pos.com` / `password123`. Demo data is development-only and must never
be seeded into production.
