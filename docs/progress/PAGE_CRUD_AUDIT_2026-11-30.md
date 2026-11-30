# Page-by-page CRUD function audit — 2026-11-30

Method: source audit of every `page.tsx` and the components/hooks it calls in
`apps/web/src`, cross-referenced against every Axum route in
`../tvsrt-backend/services/*/src/main.rs`. Then a live browser run with the web
app bound to `http://localhost:8000/api/v1` (Rust gateway) and Supabase.

Legend: **✓** route exists · **✗** no Rust route · **D** route exists but DTO
fields are dropped or response shape mismatches · **n/a** no API call.

Browser base URL is `NEXT_PUBLIC_API_BASE_URL` (`apps/web/.env.local` =
`http://localhost:8000/api/v1`). `/api/<x>` rewrites also work because the
gateway canonicalises them to `/api/v1/<x>`.

## 1. Core POS

| Page | CRUD functions | Result |
|---|---|---|
| `/pos` | GET `/categories`, `/menu-items`, `/floors`, `/customers`, `/payments/tax-configs`, `/branches`; POST `/orders` (checkout + offline replay), POST `/payments`; GET `/invoices/order/:id`, `/invoices/:id/pdf`, `/invoices/:id/receipt` | ✓ routes; **D** order payload drops notes/discount/service charge/add-ons; offline drafts are IndexedDB, not `/pos-drafts` |
| `/orders` | GET `/orders`; PATCH `/orders/:id/status`; POST `/payments`; GET `/orders/:id` | ✓ routes; **D** `branchId` filter ignored, `.invoice` absent from detail |
| `/kitchen` | GET `/kitchen/tickets`; PATCH `/kitchen/tickets/:id` | ✓ |
| `/tables`, `/tables/live` | GET/POST `/floors`; POST/PUT/DELETE/PATCH `/floors/tables[/:id]`; GET/POST `/orders/by-tables`, splits, link/transfer/unlink | ✓ routes; **D** `PUT /floors/tables/:id {status}` → 422 (needs number+floorId); merge/split helpers unwired from pages |
| `/reservations` | GET/POST/DELETE `/reservations`; PUT `/reservations/:id` | **✗ PUT missing**; **D** POST expects `customer_name`/`party_size`, UI sends camelCase → 422 |

## 2. Menu and inventory

| Page | CRUD functions | Result |
|---|---|---|
| `/menu` | GET/POST `/categories`; GET/POST/PUT/DELETE `/menu-items`; schedules, branch prices, variants, addon groups/addons CSV | Core ✓; **✗** CSV export/import, branch-price read/PUT, schedule POST/PUT, nested variant/addon POST/PUT, group attach/detach, image PUT (11 missing) |
| `/inventory` | GET `/ingredients`, `/ingredients/inventory`, `/ingredients/reorder/alerts`, `/ingredients/suppliers`, `/ingredients/purchase-orders`; POST `/ingredients`, `/ingredients/inventory/adjust`; batch list/create/usage | Core ✓; **✗** `GET /ingredients/suppliers`, `GET /ingredients/purchase-orders`, `POST /ingredients`, batch expiring/create/usage, PO receive; **D** adjust drops reason/type/idempotency |
| `/purchase-orders` | GET suppliers/ingredients/branches/purchase-orders; POST `/ingredients/purchase-orders` | **✗** supplier + PO list paths; **D** POST drops `items[]` and forces status |
| `/recipes` | GET list/detail, POST, PUT, DELETE `/recipes` | **✗ GET/POST/PUT missing**; only DELETE exists — page cannot load or save |
| `/waste` | GET `/waste`, `/branches`, `/ingredients`, `/ingredients/batches`; POST `/waste` | ✓ routes; **D** filters ignored, `batchId` dropped |

## 3. Administration and people

| Page | CRUD functions | Result |
|---|---|---|
| `/admin` | Roles GET/POST/PUT/DELETE, permissions, role-permissions; page-access GET/PUT/DELETE/reset/copy; GET `/audit` | ✓ routes; **D** `copy` drops `pageKey` (copies all pages) |
| `/admin/subscriptions` | GET/POST `/plans`, `/tenants`; PUT `/plans/:id/features`; PUT `/tenants/:id/subscription`; POST devices | **✗ PUT plan features**; **D** GET plans/tenants omit `features`, `interval`, `subscriptions`, `devices` → render `TypeError`; POST drops `priceMinor` / `billingEmail` |
| `/admin/backend`, `/admin/mobile`, `/admin/mobile-server` | Next.js dev route handlers, Electron IPC, API tester | ✓ no backend business logic in Next.js |
| `/staff` | GET/POST/PUT/DELETE `/users`, GET roles/branches/attendance; clock-in/out | ✓ routes; **✗ clock-in/out** |
| `/shifts` | GET/POST `/users/shifts`, PUT `/users/shifts/:id` | **✗ writes missing**; branch filter ignored |
| `/branches` | GET/POST/PUT/DELETE `/branches` | **✗ PUT/DELETE missing**; **D** GET omits nested restaurant |
| `/settings`, `/business-settings` | Local state only; GET `/settings`, PUT `/settings/:key` | ✓ route; **D** was string-only value — fixed this session to accept JSON |

## 4. Customers, finance, reports

| Page | CRUD functions | Result |
|---|---|---|
| `/customers` | GET/POST `/customers`, redeem, feedback, details | ✓ routes; **D** POST drops `address`; redemption sends `type:REDEEM` but server always EARN (redeem increases points) |
| `/loyalty`, `/discounts` | GET `/loyalty/config`; PUT config; GET/POST/DELETE `/discounts` | **✗ PUT loyalty config**; discounts ✓ (fixed `type` alias this session) |
| `/refunds` | GET `/orders`, GET `/payments/refunds`, POST `/payments/refund` | ✓ (GET refunds added this session); **D** `Idempotency-Key` ignored → double-refund risk |
| `/taxes` | GET/POST `/payments/tax-configs`, PUT `/:id` | ✓ (PUT added this session); **D** `active` dropped |
| `/invoices` | GET `/orders`, PDF/receipt, WhatsApp share | **✗ WhatsApp share** |
| `/reports` | GET dashboard/summary/sales/sales-paged/inventory/staff/export; GET branches/categories | Reads ✓; **✗ 4 export endpoints**; **D** paged envelope + search/sort params + byDay/topItems/paymentBreakdown shapes differ → tables/charts empty |
| `/analytics` | GET `/reports/analytics`, `/inventory/reorder/alerts` | ✓ |
| `/audit` | GET `/audit?take=500` | ✓ route; **D** `take` ignored (fixed 200) |

## 5. Cross-cutting features

| Feature | CRUD | Result |
|---|---|---|
| `/automation` | Rules GET/POST/PUT/DELETE/run, approvals GET/POST/decide, scheduled tasks GET/POST/PUT/DELETE/run, runs GET/retry | GET+DELETE ✓; **✗ 13 write/read ops missing**; **D** rule DTO omits description/conditions/actions/timestamps |
| `/integrations` | Connections GET/POST/PUT/DELETE/sync, status, logs | DELETE/status/logs ✓; **✗ 4 ops missing** |
| `/enterprise/[key]` | Dynamic resources/reports/system GET/POST/PATCH/DELETE/restore | **✗ all except `GET /enterprise/records`** |
| `/theme-designer` | GET/PUT/DELETE `/settings/theme-config`, theme profile CRUD, GET `/enterprise/resources/themeProfiles` | **✗ PUT/DELETE and profile writes**; **D** GET returns `Setting[]`, UI expects `{effective,layers}` |
| `/drafts`, `/stations` | Draft GET/PUT/DELETE; station GET/POST/PUT/DELETE | ✓ routes; **D** station DTO drops `sortOrder`/`active` |
| `/dashboard` (`/en`) | GET branches/categories/reports/kitchen/floors/staff | ✓ except **✗ `/staff`**; **D** report shapes; live run showed `Invalid time value` when a row has no timestamp |
| `/login` | POST login/refresh, GET me; password reset request/confirm | ✓ auth; **✗ password-reset endpoints** |

## Live proof (web → localhost:8000 Rust → Supabase)

After binding the dev server to the local gateway (`NEXT_PUBLIC_API_BASE_URL=
http://localhost:8000/api/v1`, `BACKEND_ORIGIN=http://127.0.0.1:8000`):

| Operation | Browser request | DB result |
|---|---|---|
| Login | `POST localhost:8000/api/v1/auth/login` → 200 | temp super-admin user row read |
| Customer CREATE | `POST /customers` → 201 | `Customer{id:f078…, name:'QA Live Customer'}` confirmed in Supabase |
| Role CREATE | `POST /roles` → 201, `PUT /roles/:id/permissions` → 200 | role `ebef68…` + 1 permission row confirmed |
| Role UPDATE | `PUT /roles/:id` → 200, permissions PUT → 200 | permissions became `automation.manage, dashboard.view` |
| Role DELETE | `DELETE /roles/:id` → 204 | role and permission rows removed |
| Role READ | `GET /roles` → 200 | live Admin/Cashier/Super Admin rows rendered |

All temporary demo rows (user, customer, role, refresh tokens) were deleted;
final DB counts returned to 3 roles / 3 users / 59 permissions.

Note: the running gateway/services are **old binaries**, so `description` was
dropped on role create/update in the live run. The new source fixes this; a
service restart is required to see it.

## Implementation pass after the audit (same session)

The following gaps were closed in Rust source. All compile and unit tests pass.

- Identity: staff `POST /users`, full `PUT /users/:id`, shift POST/PUT with branch filter,
  attendance clock-in/out, role details/description/duplicate/protection/audit,
  password-reset request/confirm (dev-only code surfaced through `devOtp`).
- Restaurant: branch PUT/DELETE (soft delete), reservation PUT with camelCase aliases and notes,
  table status PUT no longer 422, JSON settings values, theme-config GET/PUT/DELETE with
  layered merge and optimistic version check.
- Catalog: recipes GET/POST/PUT, branch-price read/upsert, schedule POST/PUT, image PUT,
  nested variant/addon writes, group attach/detach, menu CSV export/import (+ gateway route).
- Inventory: ingredient create, supplier/PO aliases, batch expiring/create/usage,
  PO receive (transactional, no double receive), adjust reason/type/idempotency,
  PO line items, waste batchId, server-side filters.
- Customers: address persistence, loyalty REDEEM (with balance guard), loyalty config PUT.
- Payments/Billing: refund idempotency, tax `active`, tax-config PUT, invoice WhatsApp share.
- Reporting: paged envelope `{data,totalPages}`, search/sort/category filters, byDay/paymentBreakdown
  object shapes, topItems qty/revenue, order detail with branch/customer/table/menuItem, CSV exports.
- Platform: plan features PUT, plan/tenant DTO fields + nested responses, page-access `pageKey`
  alias, full automation CRUD/run/retry, enterprise dynamic resource/report/system CRUD+restore.
- Notifications: integration connections GET/POST/PUT/sync, notification filters.
- Web: discounts use `/discounts`, dashboard uses `/reports/staff`, split origins on :8000.

## Still open (honest status)

- The running gateway/services are **old binaries**; the new handlers need a service restart
  with a working `DATABASE_URL` to be exercised over HTTP. The MCP server exposes SQL access
  but not a Postgres connection string, so this could not be done in this session.
- Live browser verification to date used the old binaries: customer create, role create/update/
  delete/read were confirmed end-to-end through `localhost:8000` to Supabase.
- Browser E2E for the newly added endpoints, production redeploy, and hardware tests remain open.
- `expectedVersion` in theme config is enforced; `sources` map is returned empty (cosmetic).
- Some secondary frontend helpers (merge/split panels, POS held drafts) are defined but not
  wired into the current pages — no user-visible button reaches them.
