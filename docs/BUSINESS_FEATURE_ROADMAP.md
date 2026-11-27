# Business Feature Roadmap

This document is the reference map for the Restaurant POS web app after the business expansion. It records what already exists, which screens were added on top of existing endpoints, which advanced screens/endpoints were introduced, and the admin/dev tooling that supports them.

> **Safety first:** dev backend controls and API tester writes are **development-only**. Never enable them in a production deployment. Do **not** run a production web build while `next dev` is active — the dev server and build both write `.next` and the dev server regenerates the Next.js agent instruction files.

## Scope

- Web routes live under `apps/web/src/app/[locale]/(app)`.
- API routes live under `apps/web/src/app/api`.
- Backend controllers live under `backend/src/nest`; the authoritative endpoint list is the backend Swagger document exposed through `/api/dev/backend/spec`.
- Permission keys are defined in `packages/shared/src/permissions.ts`.
- The expansion database migration is **`20261122150000_business_expansion`**.

## 1. Core features already present

These are the baseline POS capabilities that existed before the expansion and remain the foundation of the app.

| Area | Web route(s) | Representative endpoints | Permission keys |
| --- | --- | --- | --- |
| Dashboard | `/` | `GET /api/reports/dashboard` | `dashboard.view` |
| POS terminal | `/pos` | `POST /api/orders`, `GET /api/menu-items`, `GET /api/floors`, held drafts | `orders.view`, `orders.create`, `orders.update` |
| Orders | `/orders` (`#PENDING`, `#PREPARING`) | `/api/orders`, `/api/orders/{id}/status`, splits, table link/transfer/cancel | `orders.view`, `orders.create`, `orders.update`, `orders.cancel` |
| Tables & floors | `/tables` | `/api/floors`, `/api/floors/tables`, merge/unmerge/layout endpoints | `tables.view`, `tables.manage` |
| Kitchen | `/kitchen` | `/api/kitchen/tickets`, `PATCH /api/kitchen/tickets/{id}` | `kitchen.view`, `kitchen.update` |
| Menu | `/menu` | `/api/categories`, `/api/menu-items`, variants, add-ons, schedules, branch prices, images, CSV import | `menu.view`, `menu.manage` |
| Inventory | `/inventory` (`#suppliers`, `#purchaseOrders`, `#stock`, `#batches`) | `/api/ingredients`, inventory adjust/set, suppliers, purchase orders, batches, batch usage | `inventory.view`, `inventory.manage` |
| Customers | `/customers` | `/api/customers`, loyalty transactions, feedback | `customers.view`, `customers.manage` |
| Staff | `/staff` | `/api/users`, `/api/users/attendance`, `/api/users/shifts` | `staff.view`, `staff.manage`, `staff.create`, `staff.update`, `staff.delete` |
| Payments | Used inside POS/orders | `/api/payments`, `/api/payments/order/{orderId}`, refunds, discounts, tax configs | `payments.view`, `payments.create`, `payments.refund`, `payments.cashAdjust` |
| Reports | `/reports` (`#summary`) | `/api/reports/*`, business summary, CSV exports | `reports.view`, `reports.export` |
| Reservations | `/reservations` | `/api/reservations` | `reservations.view`, `reservations.create`, `reservations.update`, `reservations.delete` |
| Settings | `/settings` | Theme builder and browser-backed preferences | `settings.view`, `settings.manage` |
| Roles & admin | `/admin`, `/admin/mobile`, `/admin/backend` | `/api/roles`, `/api/permissions`, `/api/audit`, dev control routes | `roles.*`, `permissions.view`, `audit.view` |

Cross-cutting capabilities already in place: JWT auth with refresh rotation, username/password login and password reset, idempotent payment/order writes, soft deletes, audit logging, English/Tamil locale support, theme builder, offline held drafts, and role-based navigation.

## 2. Phase 1 — screens over existing endpoints

These screens expose backend capabilities that already had endpoints but lacked a dedicated management surface. They do not require new database tables.

| Screen | Route | Existing endpoint family | Permission gate |
| --- | --- | --- | --- |
| Branches | `/branches` | `/api/branches` (restaurant/branch CRUD) | `branches.view`, `branches.manage` |
| Discount templates | `/discounts` | `/api/payments/discounts` | `payments.view` |
| Refunds | `/refunds` | `/api/payments/refund` | `payments.refund` |
| Invoices | `/invoices` | `/api/invoices` (PDF/receipt/share) | `payments.view` |
| Taxes / GST | `/taxes` | `/api/payments/tax-configs` | `settings.view` |
| Reservations | `/reservations` | `/api/reservations` | `reservations.view` / `create` / `update` / `delete` |
| Shifts & cashups | `/shifts` | `/api/users/shifts`, `/api/users/attendance` | `staff.view` |
| Purchase orders | `/purchase-orders` | `/api/ingredients/purchase-orders` | `inventory.manage` |
| Audit log | `/audit` | `/api/audit` | `audit.view` (admin-only) |

## 3. Phase 2 — advanced screens and endpoints

These screens add server-backed configuration and reporting on top of the expanded schema. Endpoint paths are discovered dynamically from Swagger by the API tester; the paths below are the contract used by the expansion.

| Screen | Route | Endpoint contract | New/changed models | Permission gate |
| --- | --- | --- | --- | --- |
| Recipes & costing | `/recipes` | `/api/recipes` (recipe lines, yield, food cost, margin) | `Recipe`, `RecipeItem` | `recipes.view`, `recipes.manage` |
| Wastage | `/waste` | `/api/waste` (record/list spoilage, optional batch ancestry) | `WasteRecord`, `BatchUsage` | `waste.view`, `waste.create` |
| Loyalty rules | `/loyalty` | `/api/loyalty/config` (earn/redeem rate, minimum redeem, expiry) | `LoyaltyProgramConfig`, `LoyaltyTransaction` | `loyalty.view`, `loyalty.configure` |
| Customer analytics | `/analytics` | `GET /api/reports/analytics`, `GET /api/inventory/reorder/alerts` (customer lifetime value, retention, reorder suggestions) | Aggregates over `Customer`, `Order`, `Payment`, `Ingredient` | `reports.view` |
| Kitchen stations | `/stations` | `/api/kitchen/stations` (code, active, sort order) | `KitchenStation` | `stations.view`, `stations.manage` |
| Synced drafts | `/drafts` | `/api/pos-drafts` (resume/sync held POS carts) | `PosDraft` | `drafts.sync` |
| Business settings | `/business-settings` | `/api/settings` (server-backed key/value preferences) | `Setting` | `settings.view`, `settings.manage` |

Migration **`20261122150000_business_expansion`** is the schema checkpoint for this phase. It introduces/extends the advanced models above and keeps existing data intact. Apply it before starting the expanded backend.

## 4. Admin and dev tools

### `/admin/backend`

The Backend & APIs page is gated by `roles.view` and provides:

- Backend status, manual start command, log path, and start/stop controls.
- Swagger-backed API explorer (`/api/dev/backend/spec`) with a built-in fallback list when Swagger is unavailable.
- API tester with read-all by default, single-endpoint execution, live sample discovery, and response previews.

Hardening applied to the API tester:

- **Read-only by default.** “Run all read APIs” is always the default bulk action.
- **Writes are opt-in.** “Run all APIs” is disabled unless the dev status response contains `writesEnabled: true`.
- **`writesEnabled` source.** The status route returns `writesEnabled: process.env.NEXT_PUBLIC_ENABLE_API_TESTER_WRITES === "true"`. The exact string `true` is required; the flag is read by the dev server at startup.
- **Visible confirmation.** Every write execution (single row or bulk) shows an in-page confirmation panel before any request is sent. Bulk runs still skip `DELETE` endpoints to protect sample data.
- Per-row write buttons are disabled when writes are not enabled. Swagger loading is unaffected.

### Dev control routes

Routes: `GET /api/dev/backend/status`, `GET /api/dev/backend/spec`, `POST /api/dev/backend/start`, `POST /api/dev/backend/stop`.

Access is enforced by `apps/web/src/app/api/dev/backend/_lib/dev-control-access.ts`:

| Condition | Result |
| --- | --- |
| `NODE_ENV !== "development"` | `403` — `Dev backend controls are disabled outside development.` |
| Development, `DEV_CONTROL_TOKEN` unset | Allowed (legacy local behavior preserved) |
| Development, token set, `x-dev-control-token` missing | `401` — token required |
| Development, token set, header does not match | `403` — invalid token |
| Development, token set, header matches | Allowed |

The admin page exposes a “Dev control token” field and sends the value in `x-dev-control-token` for status, spec, start, and stop requests. The value is kept in `sessionStorage` for the current browser tab only.

Environment variables:

| Variable | Purpose |
| --- | --- |
| `DEV_CONTROL_TOKEN` | Optional shared secret required by all dev control routes when set. Do not set it in production. |
| `NEXT_PUBLIC_ENABLE_API_TESTER_WRITES` | Set to the exact string `true` to expose `writesEnabled` and enable API tester writes in development. |
| `BACKEND_CONTROL_URL` | Optional override for the local backend URL (default `http://localhost:4000`). |
| `WORKSPACE_ROOT` | Optional override used when locating the backend workspace for start/stop. |

> **Warning:** dev backend controls and API tester writes are development-only. A production build always denies dev control access, and the UI cannot enable writes there. Do not copy development `.env` values into production.

## 5. Permission key reference

Defined in `packages/shared/src/permissions.ts` and surfaced in role management:

- **Operations:** `dashboard.view`; `orders.view`, `orders.create`, `orders.update`, `orders.cancel`; `kitchen.view`, `kitchen.update`; `menu.view`, `menu.manage`; `tables.view`, `tables.manage`; `inventory.view`, `inventory.manage`; `customers.view`, `customers.manage`; `payments.view`, `payments.create`, `payments.refund`, `payments.cashAdjust`; `reports.view`, `reports.export`.
- **People:** `staff.view`, `staff.manage`, `staff.create`, `staff.update`, `staff.delete`; `reservations.view`, `reservations.create`, `reservations.update`, `reservations.delete`; `loyalty.view`, `loyalty.configure`; `drafts.sync`.
- **Configuration:** `settings.view`, `settings.manage`; `branches.view`, `branches.manage`; `recipes.view`, `recipes.manage`; `waste.view`, `waste.create`; `stations.view`, `stations.manage`.
- **Admin-only:** `roles.view`, `roles.create`, `roles.update`, `roles.delete`, `permissions.view`, `audit.view`.

Legacy `*.manage` grants still satisfy the corresponding `view`/`create`/`update`/`delete` checks through `PERMISSION_ALIASES`. `SUPER_ADMIN` and `SUPERADMIN` receive `*`; `RESTAURANT_OWNER` receives all non-admin-only keys.

## 6. Route index

| Category | Routes |
| --- | --- |
| Core app | `/`, `/pos`, `/orders`, `/tables`, `/kitchen`, `/menu`, `/inventory`, `/customers`, `/staff`, `/reports`, `/settings` |
| Phase 1 screens | `/branches`, `/discounts`, `/refunds`, `/invoices`, `/taxes`, `/reservations`, `/shifts`, `/purchase-orders`, `/audit` |
| Phase 2 screens | `/recipes`, `/waste`, `/loyalty`, `/analytics`, `/stations`, `/drafts`, `/business-settings` |
| Admin/dev | `/admin`, `/admin/mobile`, `/admin/backend` |
| Dev API | `/api/dev/backend/status`, `/api/dev/backend/spec`, `/api/dev/backend/start`, `/api/dev/backend/stop` |

Navigation is assembled in `AppLayout.tsx` and remains permission-filtered; theme-builder custom sections are validated before they can navigate.

## 7. Development notes

- Run the backend before using the API tester: `corepack yarn workspace @restaurant-pos/backend dev` (or use the start control on `/admin/backend`).
- Apply `20261122150000_business_expansion` before exercising Phase 2 endpoints.
- Keep `DEV_CONTROL_TOKEN` and `NEXT_PUBLIC_ENABLE_API_TESTER_WRITES` out of production configuration.
- **Do not run a production web build while the dev server is active.** Stop `next dev` first, then build.
