# Skyview POS web to mobile Parity Spec

Scope: the web app in `apps/web` plus canonical shared packages in `packages/` are the source of truth. The Android app in `apps/mobile` must reuse the same rules, calculations, permissions and API contracts. Only presentation is allowed to differ.

Assumption: `apps/restaurant-pos` is a machine-local link and is not a source of truth. `packages/` is canonical. The sibling backend repository is read-only here and is reached through the HTTP contract below.

Spec date: 2026-11-29.

## 1. Features and user journeys

| Route under `/[locale]/(app)` | User journey | Web source |
| --- | --- | --- |
| `/login` | Identifier or email plus password, remember me, password reset request and confirm | `apps/web/src/app/[locale]/login/page.tsx` |
| `/` dashboard | Role-scoped module cards, live counts, branch filter | `apps/web/src/app/[locale]/(app)/page.tsx` |
| `/pos` | Build cart, choose variants and addons, apply discounts, send order, print invoice, work offline | `apps/web/src/app/[locale]/(app)/pos/page.tsx`, `apps/web/src/components/pos/PosTerminalEnhanced.tsx` |
| `/orders` | List and filter orders by branch and status, detail, cancel, refund, invoice and splits | `apps/web/src/app/[locale]/(app)/orders/page.tsx` |
| `/tables`, `/tables/live` | Floor map, create and move tables, merge and unmerge, split and settle | `apps/web/src/app/[locale]/(app)/tables/page.tsx` |
| `/kitchen` | Kitchen tickets, station routing, status transitions, live sync | `apps/web/src/app/[locale]/(app)/kitchen/page.tsx` |
| `/menu` | Menu items, categories, variants, addon groups, schedules, branch prices, image, CSV import and export | `apps/web/src/app/[locale]/(app)/menu/page.tsx` |
| `/inventory`, `/purchase-orders`, `/waste`, `/stations` | Ingredients, batches, expiry, stock adjustment, purchase orders, waste records, kitchen stations | matching pages under `apps/web/src/app/[locale]/(app)` |
| `/customers`, `/loyalty` | Customer list and create, feedback, loyalty config and redemption | matching pages |
| `/staff`, `/shifts` | Users, roles, attendance clock in and out, shifts | matching pages |
| `/reports`, `/analytics`, `/audit` | Dashboards, sales, summary, inventory, staff, analytics, paged sales, exports, audit trail | `apps/web/src/lib/reports/*` |
| `/invoices`, `/refunds`, `/reservations`, `/drafts`, `/discounts`, `/taxes` | Invoice PDF and receipt, refund history, reservations, held POS drafts, discount and tax rules | matching pages |
| `/settings`, `/business-settings`, `/theme-designer` | Settings, branch and business config, theme profiles and scoped theme config | `apps/web/src/lib/theme/themeProfileApi.ts` |
| `/branches` | Branch CRUD and branch switching | `apps/web/src/app/[locale]/(app)/branches/page.tsx` |
| `/admin`, `/admin/backend`, `/admin/mobile`, `/admin/mobile-server`, `/admin/subscriptions` | Backend controls, mobile config and pairing, plans, tenants, subscriptions, devices | matching pages |
| `/automation`, `/integrations` | Rules, approvals, scheduled tasks, runs, connections, status and logs | `apps/web/src/components/automation/api.ts`, `apps/web/src/components/integrations/api.ts` |
| `/enterprise/[key]` | Generic resource, report and system workspaces selected from the shared catalog | `apps/web/src/components/enterprise/*`, `packages/shared/src/enterpriseCatalog.ts` |

Web exposes 40 localized page files and 5 route handlers. Enterprise catalog declares 167 navigation items across existing, report, resource, system and action surfaces. Navigation is generated from the catalog, never hand written.

## 2. Data models and types

| Entity or type | Definition | Notes |
| --- | --- | --- |
| `AuthUser` | `apps/web/src/store/authStore.ts` | `id`, `name`, `email`, optional `username`, `role`, `branchId`, `branchName`, `permissions` |
| `MoneyMinor` | `packages/business-logic/src/money.ts` | integer paise internally, rupees on legacy backend bodies |
| Order | `packages/business-logic/src/order.ts`, `packages/pos-core/src/order.ts` | statuses `PENDING`, `ACCEPTED`, `PREPARING`, `READY`, `SERVED`, `COMPLETED`, `CANCELLED`; types `DINE_IN`, `TAKEAWAY`, `PICKUP`, `DELIVERY`, `COUNTER`, `ONLINE` |
| Kitchen ticket | `packages/business-logic/src/order.ts` | statuses `NEW`, `ACCEPTED`, `PREPARING`, `READY`, `COMPLETED` |
| Table | `packages/validation/src/index.ts` | statuses `AVAILABLE`, `OCCUPIED`, `RESERVED`, `CLEANING`; `MERGED` is derived |
| Tax rule | `packages/validation/src/index.ts` | `cgstRate`, `sgstRate`, `igstRate`, `mode` in `EXCLUSIVE` or `INCLUSIVE`, `interState` |
| Create order input | `packages/validation/src/index.ts` | UUID idempotency key, one or more items, optional discount and charges in minor units, notes up to 1000 |
| Record payment input | `packages/validation/src/index.ts` | methods `CASH`, `UPI`, `QR`, `CARD`, `ONLINE`, `BANK_TRANSFER`, positive integer `amountMinor`, reference up to 120, UUID idempotency key |
| Sync operation | `packages/business-logic/src/sync.ts` | `CREATE_ORDER` or `RECORD_PAYMENT`, statuses `pending`, `syncing`, `synced`, `conflict`, `failed` |
| Theme config | `apps/web/src/lib/api.ts` | envelope `{ key, scope, value, version, updatedAt }`, scopes `theme:global`, `theme:module:*`, `theme:page:*`, `theme:component:*` |
| Appearance and locale | `packages/configuration/src/index.ts` | appearance `light`, `dark`, `system`; locale `en`, `ta`; defaults `light` and `en` |

Web cache schema: Dexie `pos-offline-queue` v1 `operations(id, &idempotencyKey, status, queuedAt)`, v2 `cachedMenu`, `cachedTables`, `cachedSettings`, v3 `printJobs`.

## 3. API contracts

Base is `/api` through the Next rewrite to `https://skyview-all-api.onrender.com`; `BACKEND_ORIGIN` overrides the origin. Auth header is `Authorization: Bearer <memory token>`. Order and payment writes send `Idempotency-Key`.

### Auth and session

| Method | Path | Shape |
| --- | --- | --- |
| POST | `/auth/login` | `{ identifier, password }` returns `{ user, accessToken, refreshToken }` |
| POST | `/auth/refresh` | `{ refreshToken }` returns `{ accessToken, refreshToken }` |
| POST | `/auth/logout` | `{ refreshToken }`, 5 second timeout, failures never block local cleanup |
| GET | `/auth/me` | returns `{ user }` |
| POST | `/auth/password-reset/request` | `{ email }` |
| POST | `/auth/password-reset/confirm` | `{ email, otp, newPassword }` |

### Catalog, staff, admin

| Method | Path | Shape |
| --- | --- | --- |
| GET, POST | `/branches` | branch `{ name, code, restaurantId, address nullable, phone nullable }` |
| PUT, DELETE | `/branches/:id` | same payload or delete |
| GET, POST, PUT, DELETE | `/users`, `/users/:id` | user form payload |
| GET | `/users/roles`, `/users/attendance`, `/users/shifts` | lists |
| POST | `/users/attendance/clock-in`, `/users/attendance/:id/clock-out` | attendance payload |
| GET, POST, PUT | `/users/shifts`, `/users/shifts/:id` | shift `{ userId, branchId, startTime, endTime?, openingCash default 0, closingCash?, status default OPEN }` |
| GET, PUT, DELETE | `/roles`, `/roles/:id`, `/roles/:id/permissions` | `{ permissions }` |
| GET | `/permissions` | list |
| GET, POST | `/plans` | plan payload |
| PUT | `/plans/:id/features` | feature payload |
| GET, POST | `/tenants` | tenant payload |
| PUT | `/tenants/:id/subscription` | subscription payload |
| POST | `/tenants/:id/devices` | device payload |
| GET, PUT, DELETE, POST | `/page-access`, `/page-access/:id`, `/page-access/reset`, `/page-access/copy` | `{ entries }` |
| GET | `/audit` | filters such as `entity=PageAccessGrant&take=100` |
| GET, PUT | `/settings`, `/settings/:key` | `{ value }` |

### Menu, recipes, stations

| Method | Path | Shape |
| --- | --- | --- |
| GET, POST, PUT, DELETE | `/menu-items`, `/menu-items/:id` | menu item payload |
| GET | `/menu-items/:itemId` | detail |
| GET, POST | `/categories` | category payload |
| GET, POST, PUT, DELETE | `/menu-items/addon-groups`, `/menu-items/addon-groups/:groupId` | `{ name, required, minSelect, maxSelect }` |
| POST, PUT, DELETE | `/menu-items/addon-groups/:groupId/addons`, `/menu-items/addons/:addonId` | `{ name, price, available }` |
| POST, PUT, DELETE | `/menu-items/:itemId/variants`, `/menu-items/variants/:variantId` | `{ name, priceDelta, sku, available }` |
| POST, DELETE | `/menu-items/:itemId/addon-groups/:groupId` | attach or detach |
| GET, POST, PUT, DELETE | `/menu-items/:itemId/schedules`, `/menu-items/:itemId/schedules/:scheduleId` | `{ branchId?, dayOfWeek, startMinute, endMinute, enabled }` |
| GET, PUT, DELETE | `/menu-items/:itemId/branch-prices/:branchId` | `{ price, active }` |
| PUT | `/menu-items/:itemId/image` | image metadata |
| GET, POST | `/menu-csv/export`, `/menu-csv/import` | blob download, `{ csv }` |
| GET, POST, PUT, DELETE | `/recipes`, `/recipes/:id` | recipe payload |
| GET, POST, PUT | `/kitchen/stations`, `/kitchen/stations/:id` | station payload |

### Inventory, purchase orders, waste

| Method | Path | Shape |
| --- | --- | --- |
| GET, POST | `/ingredients` | ingredient payload |
| GET | `/ingredients/batches`, `/ingredients/batches/expiring`, `/ingredients/inventory`, `/ingredients/reorder/alerts`, `/inventory/reorder/alerts`, `/ingredients/suppliers` | filtered lists |
| POST | `/ingredients/batches`, `/ingredients/batches/:id/usage`, `/ingredients/inventory/adjust` | batch, usage or adjustment payload |
| GET, POST | `/ingredients/purchase-orders` | `{ supplierId, branchId, lines[] }` |
| POST | `/ingredients/purchase-orders/:id/receive` | receive payload |
| GET, POST | `/waste` | filtered list, waste payload |

### Orders, payments, refunds, invoices

| Method | Path | Shape |
| --- | --- | --- |
| GET | `/orders` | params `{ branchId?, status? }` |
| GET | `/orders/:id` | detail, may arrive wrapped as `{ invoice? }` |
| POST | `/orders` | `BackendOrderBody` plus `Idempotency-Key` UUID |
| PATCH | `/orders/:id/status` | `{ status }` |
| POST | `/payments` | `{ orderId, method, amount }`, amount in rupees, `Idempotency-Key` |
| GET | `/payments/refunds`, `/payments/discounts`, `/payments/tax-configs` | lists, refund failures swallowed |
| POST | `/payments/refund` | `{ orderId, amount, reason }`, reusable idempotency key on retry |
| POST | `/payments/discounts` | `{ name, type, value, active }`, `PERCENT` at most 100 |
| POST, PUT | `/payments/tax-configs`, `/payments/tax-configs/:id` | rates from 0 to 100 |
| GET | `/invoices/order/:id`, `/invoices/:id/share/whatsapp`, `/invoices/:id/:action` | invoice, share URL with `noopener,noreferrer`, `pdf` or `receipt` blob or text |
| GET, POST | `/orders/:id/splits` | splits payload |
| POST | `/orders/:id/splits/:splitId/settle` | settle payload |

`BackendOrderBody` is in rupees: `branchId`, optional `tableId`, `customerId`, `notes`, `type`, `discount`, `serviceCharge`, `deliveryCharge`, `items[]` where each item has `menuItemId`, optional `variantName`, `quantity`, `addons[]`, `discount`, optional `notes`. Addon price is divided by quantity so backend multiplication matches shared paise totals.

### Kitchen, floors and tables

| Method | Path | Shape |
| --- | --- | --- |
| GET | `/kitchen/tickets` | `branchId`; dashboard polls every 15000 ms |
| PATCH | `/kitchen/tickets/:id` | `{ status }` |
| GET | `/floors`, `/floors/merge-groups` | `branchId?`, `floorId?` |
| POST | `/floors/tables` | `CreateTableInput` |
| PATCH | `/floors/tables/:id/position`, `/floors/tables/:id/floor` | `GridPoint`, `{ floorId }` |
| PUT | `/floors/tables/:id` | `{ status }` |
| DELETE | `/floors/tables/:id` | delete |
| POST | `/floors/tables/merge`, `/floors/tables/unmerge` | `{ tableIds, primaryTableId }`, `{ groupId }` |
| POST | `/orders/:id/transfer-table`, `/link-table`, `/unlink-table` | `{ tableId }` |

### Customers, reservations, drafts, reports

| Method | Path | Shape |
| --- | --- | --- |
| GET, POST | `/customers` | filters or `{ name, phone?, email?, address? }` |
| POST | `/customers/feedback`, `/customers/:customerId/loyalty` | feedback or redemption payload |
| GET, PUT | `/loyalty/config` | normalized loyalty config |
| GET, POST, PUT, DELETE | `/reservations`, `/reservations/:id` | `{ customerName, partySize, time, tableId?, phone?, notes?, status default BOOKED }` |
| GET, PUT, DELETE | `/pos-drafts`, `/pos-drafts/:key` | draft payload |
| GET | `/reports/dashboard`, `/sales`, `/summary`, `/inventory`, `/staff`, `/analytics`, `/sales/paged` | filters `from`, `to`, `branchId`, `categoryId` plus paging fields |
| GET | `/reports/:type/export` | `type` in `sales`, `inventory`, `staff`, `summary`; `format` in `csv`, `xlsx`, `pdf`; blob |

### Automation, integrations, enterprise, theme

| Method | Path | Shape |
| --- | --- | --- |
| GET, POST, PUT, DELETE | `/automation/rules`, `/automation/rules/:id` | rule payload |
| POST | `/automation/rules/:id/run`, `/automation/approvals/:id/decide`, `/automation/scheduled-tasks/:id/run`, `/automation/runs/:id/retry` | decide body `{ decision, comment? }` |
| GET, POST | `/automation/approvals`, `/automation/scheduled-tasks`, `/automation/runs?status=` | list helpers coerce non arrays to empty arrays |
| GET, POST, PUT, DELETE | `/integrations/connections`, `/integrations/connections/:id` | connection payload |
| POST | `/integrations/connections/:id/sync` | sync |
| GET | `/integrations/status`, `/integrations/logs` | lists |
| GET, POST, PATCH, DELETE | `/enterprise/resources/:key`, `/enterprise/resources/:key/:id`, `/enterprise/resources/:key/:id/restore` | dynamic CRUD |
| GET | `/enterprise/reports/:key`, `/enterprise/system/:key` | filters without pagination |
| GET, POST, PATCH | `/enterprise/resources/themeProfiles`, `/enterprise/resources/themeProfiles/:id` | `{ name, code: "theme-designer-workspace", payload, status: "ACTIVE" }` |
| GET, PUT, DELETE | `/settings/theme-config` | scope query, envelope with `expectedVersion`; `value: null` deletes |

### Web route handlers

| Path | Contract |
| --- | --- |
| GET `/api/mobile/config` | `{ apkUrl, lanOrigin, addresses, backendUrl, backendOrigin, backendReady, detectedAt }`, no store |
| GET `/api/dev/backend/status`, `/spec`, POST `/start`, `/stop` | development only, `x-dev-control-token`, 401 missing, 403 wrong, spec proxies `/docs-json` with 4000 ms timeout |

### Errors and retry

Error kinds are `network`, `auth`, `validation`, `conflict`, `server`. Status mapping: 401 and 403 to auth, 409 to conflict, 400 and 422 or `validation.*` to validation, no status or network codes to network, other 400 and above to server. Only network and server retry. Mutation requests never retry. Transport timeout is 15000 ms in the shared API client. User text comes from `resolveApiMessage(locale, error)`, never backend free text.

### Realtime

Socket path is `/socket.io`, `io("/", { autoConnect: false, transports: ["websocket", "polling"] })`. Emits `join:branch` and `join:kitchen` with active branch id or `all`. Events: `order:new`, `order:updated`, `ticket:updated`, `item:updated`. Own echoes are suppressed by `clientId` or `terminalId`, bursts are batched on animation frame, logout clears subscriptions.

## 4. Business rules

### Validation

- Branch: `name`, `code`, `restaurantId` required; `address` and `phone` nullable strings.
- Table: number required, at most 20 characters, capacity 1 to 50, grid position bounded by `GRID_COLUMNS` and `GRID_ROWS`, merge selection 2 to 20 unique ids.
- Split modes `EQUAL`, `PERCENTAGE`, `CUSTOM`; settle methods `CASH`, `UPI`, `QR`, `CARD`, `ONLINE`, `BANK_TRANSFER`.
- Customer: `name` required, phone regex `^[0-9+\-() ]{7,20}$`, email and address optional.
- Reservation: `customerName` required, `partySize` positive integer, `time` ISO.
- Discount: `PERCENT` at most 100. Tax rates 0 to 100.
- Purchase order: `supplierId` and `branchId` required, at least one line with valid `ingredientId`, positive integer-ish quantity and non negative unit cost; invalid lines skipped; total rounded with `Math.round(total * 100) / 100`.
- Money: `decimalToMinor` accepts `/^\d+(?:\.\d{1,2})?$/`, throws on invalid, non finite or negative; `minorToDecimal` throws on non integer.
- Order: at least one line; discount greater than gross subtotal throws `order.discountTooHigh`.

### Money, tax and rounding

`MoneyMinor` is integer paise. `calculateTax` uses `igstRate` for inter state orders and `cgstRate + sgstRate` for intra state, allocating through `allocateByWeights`. `calculateOrderTotals` computes gross subtotal, line discounts, order discount, service charge, delivery charge and tax. Change is display only and is never persisted. Post payment amount is rupees while validation input is paise, so conversion happens at the request boundary.

### Status transitions

Order statuses move from `PENDING` through `ACCEPTED`, `PREPARING`, `READY`, `SERVED` to `COMPLETED`, or to `CANCELLED` with confirmation. Kitchen tickets move from `NEW` through `ACCEPTED`, `PREPARING`, `READY` to `COMPLETED`. Tables use `AVAILABLE`, `OCCUPIED`, `RESERVED`, `CLEANING`; `MERGED` is derived from merge groups.

### Permissions

Wildcard `*` grants all. A grant ending in `.*` grants that prefix. `manage` implies related view, create, update and delete actions. `SUPER_ADMIN` and `SUPERADMIN` normalize to all permissions. Admin only keys cover roles, permissions, audit and page access. Client gating is UX only; backend guards are authoritative. Page access actions are `view`, `create`, `edit`, `delete`, `approve`, `assign`, `revoke`, `export`; subjects `USER`, `ROLE`, `BRANCH`; effects `ALLOW` and `DENY`; precedence user over branch over role, and explicit deny always wins.

### Feature flags and configuration

`NEXT_PUBLIC_ENABLE_API_TESTER_WRITES` enables dev write actions. `DEV_CONTROL_TOKEN` protects dev backend controls. `BACKEND_ORIGIN`, `MOBILE_BACKEND_URL`, `NEXT_PUBLIC_API_BASE_URL` and `NEXT_PUBLIC_MOBILE_APK_URL` configure transport and pairing. Swagger is enabled in production by `SWAGGER_ENABLED=true`.

### Date, time, currency and locale

Timezone is `Asia/Kolkata`. Intl locales are `en-IN` and `ta-IN`. Locale values accepted: `en`, `en-IN`, `ta`, `ta-IN`, browser headers and stored value. Locale cookie is `NEXT_LOCALE`, storage key is `pos.locale`. Default report range is the last 7 inclusive days, previous range is the immediately preceding inclusive range of the same length.

### Offline and idempotency

One idempotency key per logical order or payment attempt. Offline operations enqueue the exact body and key. Sync config: `maxAttempts` 5, `baseDelayMs` 1000, `maxDelayMs` 60000, `batchSize` 25, exponential backoff capped at 60 seconds. Aggregate status precedence is `syncing`, `conflict`, `failed`, `pending`, `synced`. Conflict strategies: server wins uses remote version; local wins bumps to remote version plus one; manual stays manual for equal or newer local and accepts strictly newer remote. Text containing "still in progress" is retryable with the same key; text containing "previously failed" is terminal and needs a new key. Explicit 409 idempotency text never becomes a version conflict. Web serializes sync with the `skyview-pos-sync` lock, runs every 15 seconds and also on online and visibility change.

### Enterprise sanitization and validation

Enterprise values are recursively stripped of keys matching `url`, `password`, `secret`, `token`, `credential`, `api_key`, `authorization`, `private`. Field validation covers `required`, `invalidJson`, `invalidNumber`; booleans stringify to `true` or `false`, number and currency fields use `Number(value)`, JSON fields are parsed. CSV uses BOM, CRLF and quoted cells.

## 5. State and caching

React Query defaults: `staleTime` 30000 ms, `gcTime` 300000 ms, `MAX_RETRIES` 3, retry delay `min(30000, 1000 * 2^attempt) + random(0..249)`, `refetchOnReconnect` true, `refetchOnWindowFocus` false, mutations retry false.

Domain policy: auth 60000 with focus true; page access 1000 with focus true; branches, menu, settings and receipts 300000; tables, drafts and notifications 30000 with focus true for tables and notifications; orders 15000 with focus true; kitchen 10000 with focus true; customers, inventory, reports, audit and enterprise 60000; payments 120000.

Invalidation: POS success invalidates orders and reports; table mutations invalidate tables; kitchen mutations and live sync invalidate kitchen; live POS sync invalidates orders, reports and kitchen; page access invalidates page access and auth me; branch switch invalidates the whole query client.

Dexie cached values prime React Query for `menu-items`, `categories`, `floors:<branchId or all>` and `customers`, and successful network results write back to Dexie.

## 6. Auth and session

Tokens live in memory in the Zustand auth store. The user object persists in `localStorage["user"]`; legacy token values are adopted once then erased. Idle expiry is 30 minutes, or 12 hours when remembered; warning thresholds are 2 minutes and 5 minutes. JWT `exp` is inspected client side only. A 401 skips public auth paths, refreshes once, updates tokens and refreshes socket auth; refresh failure logs out and redirects to the localized login route. Landing route resolves from role and permission; when no route is allowed the refresh token is revoked and `auth.invalid` is set. Logout posts the refresh token with a 5 second timeout, then resets auth, cart, navigation, POS layout, query client, socket and realtime subscriptions.

`useAuthMe` uses key `["auth","me"]`, `refetchOnMount: false` and a module level in flight guard per access token. `usePermissions` prefers stored grants, falls back to `permissionsForRole(role)`, bypasses for super admin, and is UX only.

## 7. Side effects

- Printing uses the hardware package adapters through receipts; thermal widths are 58mm at 32 columns and 80mm at 48 columns, ESC/POS payload is reset, receipt, cut, A4 is 210 by 297 portrait with GST fields and Tamil fallback.
- Invoice share opens a URL with `noopener,noreferrer`; exports download blobs named `<type>-report.<format>`.
- Payments, refunds and orders send `Idempotency-Key`; refund failure keeps the pending attempt so retry reuses the key.
- Notifications come from Socket.IO events and expiring batch alerts.
- Logout resets every realtime subscription.
- POS success clears cart and held draft, stores last checkout and refreshes drafts.
- Theme profiles and scoped config persist through the enterprise resource and settings APIs with optimistic `expectedVersion`.

## 8. Copy and i18n

Canonical catalogs are `packages/shared/src/locales/en.json` and `ta.json`, each with 36 sections and 2679 leaf strings. Helper is `packages/shared/src/i18n.ts`. Labels use `nav.<key>`, descriptions use `enterprise.descriptions.<key>`. Error text uses `api.errors.*`. Documented inline exceptions in web are the Tamil remember me label on login, Tamil search aliases in `apps/web/src/config/navigation.ts`, sample `nameTa` values in `apps/web/src/lib/apiSamples.ts`, and dev backend messages in `apps/web/src/app/[locale]/(app)/admin/backend/messages.ts`. Theme builder labels live in `apps/web/src/components/settings/themeBuilderLabels.ts`.

## 9. Mobile presentation constraints

Mobile keeps web business logic but uses a distinct presentation direction recorded in `docs/mobile-design-direction.md` and the shared `DESIGN.md`: one teal accent, calm dense operational layout, NativeWind tokens, MaterialCommunityIcons, 48dp touch targets, English and Tamil strings from the shared catalogs, dark and light themes both complete. Native storage adapters replace browser storage: `AsyncStorage` or SQLite for preferences and queue state, `expo-secure-store` for tokens, Expo Router for navigation.
