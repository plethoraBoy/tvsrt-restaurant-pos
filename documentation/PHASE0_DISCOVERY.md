# Phase 0 — Discovery and Baseline

Date: 2026-11-22

> Update 2026-11-25: the legacy Vite `frontend/` workspace was removed from the repository.
> References to it below describe the pre-removal state.

## Detected operating mode

**Restaurant/cafe POS.** Evidence: dine-in/takeaway/delivery/online order types, Kitchen Display
System, floor/table management, recipe-based inventory deduction, GST invoice/receipt generation,
Tamil/English receipt fonts, and waiter/cashier/kitchen roles. No retail swap is warranted.

## Scope and isolation

All work remains under `restaurant-pos/`. The existing website at the repository root is treated as
read-only. All current implementation changes are uncommitted in the working tree; no data, schema,
storage key, API contract, or authentication flow was reset during Phase 0.

## Architecture snapshot

### Monorepo and runtime topology

- Package manager: Yarn 4.18.1 via Corepack, `nodeLinker: node-modules`.
- Root workspaces: `apps/*`, `packages/*`, `backend`, `tests`.
- Default runtime: Express gateway (`backend/src/gateway.ts`) mounting the Nest application and one
  shared Socket.IO server.
- Alternate runtimes still present: bare Nest (`backend/src/nest/main.ts`) and legacy Express
  (`backend/src/server.ts` + `backend/src/routes/*`).
- Default dev command starts only backend and web (`package.json:17`).

### Web app

- Framework: Next.js 16.4.6 App Router, React 19.3.0, Tailwind CSS v4, next-intl 4.
- Locales: `en` and `ta`; dynamic routes are under `apps/web/src/app/[locale]`.
- Primary routes: dashboard, POS, orders, kitchen, tables, menu, inventory, customers, staff,
  reports, settings, login.
- Shell: `apps/web/src/components/layout/AppLayout.tsx` builds sidebar/topbar nav from
  theme-builder navigation config and custom sections.
- State: Zustand stores for auth, cart, theme, theme builder, POS layout; TanStack Query for server
  state; local Axios client at `apps/web/src/lib/api.ts` with localStorage tokens and manual refresh.
- Offline: IndexedDB queue (`queueStore.ts`, `idb.ts`) plus retry/backoff sync engine; held drafts in
  `lib/pos/heldDrafts.ts`; sockets in `lib/socket.ts`.
- Theme: `themeStore` handles `light | dark | system`; `themeBuilderStore` handles builder presets,
  design tokens, accessibility, palette, component tokens, import/export, undo/redo, and library.
- No-flash boot scripts live in `apps/web/src/app/[locale]/layout.tsx`; hydrated application happens
  through `components/providers/Providers.tsx`.

### Backend and data

- Nest modules: Prisma, Common, Audit, Auth, Users, Branches, Menu, Floors, Orders, Kitchen,
  Payments, Inventory, Customers, Reports, Reservations.
- Cross-cutting controls: global Nest `JwtAuthGuard` + `PermissionsGuard`, many `@Permissions`
  decorators, audit service, idempotency service with Redis/DB + payload hashing, bcrypt hashing,
  refresh-token rotation with family revocation, Helmet/CSP, CORS, Decimal-safe JSON.
- Authoritative backend schema: `backend/prisma/schema.prisma` (SQLite locally) with Decimal money.
- Production-intended schema: `database/schema.postgres.prisma` with PostgreSQL Decimals.
- Stale schema: `database/schema.prisma` with Float money and missing newer entities.
- Migrations are under `backend/prisma/migrations/*` and `database/migrations/*`; backend scripts do
  not currently pass `--schema`, so the PostgreSQL schema is not selected by standard commands.
- Seed script creates realistic restaurant data and six demo users, all using `password123`.

### Shared packages

- `@restaurant-pos/api-client` — canonical fetch client with refresh rotation and idempotency; used
  by mobile and desktop, but not by the web app.
- `@restaurant-pos/business-logic` — money, GST, order totals, inventory, sync rules.
- `@restaurant-pos/pos-core` — cart/order/formatting helpers.
- `@restaurant-pos/validation` — Zod schemas, largely unused by backend.
- `@restaurant-pos/types`, `configuration`, `shared`, `ui`, `hardware`, `receipts` — domain contracts,
  tokens/constants/locales, web primitives, device adapters, document builders.

### Mobile and desktop

- Active mobile app: Expo Router under `apps/mobile/src/app`, with secure token storage, SQLite KV,
  Zustand stores, providers, sync hooks, and EN/TA locales.
- Active desktop app: Electron under `apps/desktop` with context isolation, validated IPC channels,
  hardware manager, offline queue, and canonical API client sync.
- Legacy duplicate roots `desktop/` and `mobile/` remain and are not part of the documented target
  layout; the former `frontend/` Vite workspace was removed on 2026-11-25.

## Dependency and implementation risk list

### Critical/high security and correctness

1. `GET /api/auth/me` returns the full Prisma user, including `passwordHash`
   (`nest/common/guards/jwt-auth.guard.ts`, `nest/auth/auth.controller.ts`; same pattern in legacy
   `routes/auth.ts`).
2. Nest HTTP services generally accept client-supplied `branchId` without comparing it to
   `user.branchId`; Socket.IO joins do enforce branch scope, HTTP does not.
3. JWT secrets fall back to `dev-secret`/`dev-refresh` when environment variables are absent; no
   fail-fast production validation.
4. Swagger is enabled by default unless `SWAGGER_ENABLED=false`.
5. The default gateway has no rate limiter; `rateLimitMax` is declared but unused. Login has no
   brute-force protection on the default surface.
6. Legacy Express routes are an effectively unguarded admin API if `start:express` is used: raw
   `req.body`, almost no permission checks, no branch scoping, no audit, stateless refresh, and no
   inactive/deleted user checks.
7. Three Prisma schemas disagree; the stale `database/schema.prisma` uses Float money and lacks newer
   entities. Standard backend scripts do not select the PostgreSQL schema.
8. Payment recording double-counts the newly created payment when computing paid total, allowing
   premature `COMPLETED`, early table release, and early invoice creation.
9. Refund idempotency is optional, refund amounts are not capped against paid amount, and refunds do
   not update order/table state.
10. Add-on totals are inconsistent between client and backend for quantity greater than one.
11. Web navigation is not role-aware; shared RBAC helpers exist but are unused in the web app.
12. Navigation/overlay layering is inconsistent: theme sheet 9999, dialogs 10000/10001, dropdowns
   10002, toasts 60, tooltips 70, floating theme button 45, sidebar 40.
13. Inline no-flash theme script uses a simple luminance threshold while hydrated code uses WCAG
   ratio selection, causing possible pre/post-hydration contrast drift.
14. Theme builder exposes nonfunctional `right sidebar` positioning and an `auto` appearance value
   outside the documented `light | dark | system` contract.

### Toolchain and dependency risks

- TypeScript resolves to 5.9.3, 6.0.3, and 7.0.2 across workspaces.
- React resolves to 19.3.0 and 19.3.1.
- Node engines range from `>=20.19.0` to `>=22.13.0`; mobile requires Node 22.
- Express 4.22.3 is mounted with Nest's Express 5.2.1 adapter in the same lockfile.
- `bcryptjs` is pinned at 2.4.3; `socket.io` 4.7.5 and `socket.io-client` 4.8.4 are skewed.
- Root `resolutions` for `tar`, `tinypool`, `deepmerge-ts`, and `effect` indicate transitive constraints
  that must remain enforced.
- Likely unused: web's declared `@restaurant-pos/api-client`; `framer-motion`/`motion`; frontend's
  `@restaurant-pos/shared` and `@restaurant-pos/validation`; `@restaurant-pos/hardware` and
  `@restaurant-pos/receipts` have no workspace consumers.
- Legacy `desktop/` and `mobile/` manifests are outside workspaces and outside `yarn.lock`/audit.
- `yarn outdated` is not available in this Yarn 4 setup; dependency-age risk was derived from
  manifests and lockfile inspection instead.

### Duplicate/dead surfaces

- Pre-removal: two full web apps existed (`apps/web` and the now-removed `frontend`).
- Two active API clients in web (`apps/web/src/lib/api.ts` vs unused `@restaurant-pos/api-client`).
- Two backend generations (Nest and legacy Express routes).
- Two Electron shells and two Expo apps.
- POS component pairs (`PosTerminalEnhanced` vs `PosTerminal`, `PosCartPanel` vs `CartPanel`,
  `PosMenuGrid` vs `MenuBrowser`).
- Four offline implementations (web IndexedDB, frontend localStorage, mobile SQLite, desktop file).
- Theme drift: docs say exactly three appearance modes; frontend has six themes; builder adds
  `auto` and a separate preset/density/font system.

## Baseline verification

Executed on 2026-11-22 from `restaurant-pos/`:

| Gate | Result |
| --- | --- |
| `corepack yarn lint` | Passed |
| `corepack yarn typecheck` | Passed |
| `corepack yarn build` | Passed; Next.js standalone, backend, Electron main/preload, Expo Android export, Vite frontend all built |
| `corepack yarn test` | Passed; backend 17 files / 56 tests, web 25 files / 136 tests, plus all shared package suites |
| `corepack yarn i18n:audit` | Passed; 852 catalog keys, 433 static web keys, 21 dynamic namespaces |
| `corepack yarn security:audit` | Passed with no high-or-above audit suggestions |
| `corepack yarn outdated` | Unavailable in Yarn 4; replaced with manifest/lockfile inspection |

Build warning retained: the Vite frontend emits a chunk-size warning for a bundle over 500 kB.
Nest decorator-metadata warnings can appear under `tsx`; production `tsc` output emits metadata.

## Files changed in Phase 0

- `documentation/CHANGELOG.md` — added.
- `documentation/DECISIONS.md` — added.
- `documentation/PHASE0_DISCOVERY.md` — added (this file).

No application source, schema, migration, test, or configuration file was changed in Phase 0.

## What remains

- Phase 1: turn the risks above into the formal Bug & Risk Register with severity, root cause, fix,
  and status; then fix every Critical/High item and medium items that do not require redesign.
- Phase 2: reconcile the three Prisma schemas, add explicit schema selection, document migration and
  rollback, and enforce server-side branch/tenant scoping.
- Phase 3: harden auth/RBAC/secrets/audit and remove the legacy unguarded route surface from runtime.
- Phase 4 onward: navigation, business completeness, offline/PWA, theme/contrast rollout, QA,
  deployment, and documentation.
