# API documentation

The authoritative OpenAPI/Swagger document is served through the Express gateway at `/docs`. This file
summarizes the implemented REST contract used by web, mobile, and desktop. The default `dev`/`start`
scripts run the Express gateway, which mounts the full Nest domain application behind the same `/api`
prefix; `dev:nest`/`start:nest` and `dev:express`/`start:express` remain available as explicit aliases.

## Base URL

- Backend: `http://localhost:4000/api`
- Health check: `http://localhost:4000/health` (outside the global prefix)
- Next.js proxy: `http://localhost:3000/api/*` → `http://localhost:4000/api/*`
- Socket.IO: `http://localhost:4000` with `/socket.io/*` proxied by Next.js

## Authentication

| Method | Path | Description |
| --- | --- | --- |
| POST | `/auth/login` | Returns access token, refresh token, and user with permissions |
| POST | `/auth/refresh` | Rotates a refresh token; reuse revokes the token family |
| POST | `/auth/logout` | Revokes the current refresh token |
| GET | `/auth/me` | Returns the authenticated user |

Protected routes use `Authorization: Bearer <accessToken>`. Sensitive routes additionally use
permission guards such as `payments.refund`, `reports.export`, and `settings.manage`.

## Implemented resources

### Core

| Resource | Routes | Notes |
| --- | --- | --- |
| Audit | `GET /audit` | Database-backed audit log |
| Branches | `GET/POST /branches`, `GET/PUT/DELETE /branches/:id` | Multi-branch scoping |
| Categories | `GET/POST /categories`, `PUT/DELETE /categories/:id` | Menu grouping |
| Reservations | `GET/POST /reservations`, `GET/PUT/DELETE /reservations/:id` | Booking CRUD |

### Menu

| Method | Path | Description |
| --- | --- | --- |
| GET/POST | `/menu-items` | List/create menu items |
| GET/PUT/DELETE | `/menu-items/:id` | Read/update/delete a menu item |
| GET/POST | `/menu-items/addon-groups` | Add-on group CRUD |
| PUT/DELETE | `/menu-items/addon-groups/:gid` | Update/delete an add-on group |
| POST | `/menu-items/addon-groups/:gid/addons` | Add an option to a group |
| PUT/DELETE | `/menu-items/addons/:aid` | Update/delete an add-on |
| POST | `/menu-items/:id/variants` | Create a variant |
| PUT/DELETE | `/menu-items/variants/:vid` | Update/delete a variant |
| POST/DELETE | `/menu-items/:id/addon-groups/:gid` | Attach/detach a group to an item |
| GET/POST | `/menu-items/:itemId/schedules` | List/create availability schedules |
| PUT/DELETE | `/menu-items/:itemId/schedules/:scheduleId` | Update/delete a schedule |
| GET | `/menu-items/:itemId/branch-prices` | List branch-specific prices |
| PUT/DELETE | `/menu-items/:itemId/branch-prices/:branchId` | Upsert/delete a branch price |
| GET/PUT | `/menu-items/:itemId/image` | Item image metadata (`imageUrl`, `imageAlt`, `imageCredit`) |
| GET/PUT | `/categories/:categoryId/image` | Category image metadata |
| GET | `/menu-csv/export` | Export catalog as CSV |
| POST | `/menu-csv/import` | Validate/dry-run or upsert catalog rows from CSV |

The menu schema also carries `imageAlt` and `imageCredit` on categories and items. Image endpoints
store metadata/URLs rather than uploading binary files.

### Tables, orders, and kitchen

| Method | Path | Description |
| --- | --- | --- |
| GET/POST | `/floors` | List/create floors |
| PUT/DELETE | `/floors/:id` | Update/delete a floor |
| GET | `/floors/:floorId/tables` | Tables on a floor |
| POST/PUT/DELETE | `/floors/tables[/:id]` | Table CRUD |
| PUT | `/floors/tables/layout` | Persist drag-and-drop positions |
| GET | `/floors/merge-groups` | Current merged table groups |
| POST | `/floors/tables/merge` | Merge tables |
| POST | `/floors/tables/unmerge` | Unmerge tables |
| PATCH | `/floors/tables/:id/position` | Update one table position |
| PATCH | `/floors/tables/:id/floor` | Move a table between floors |
| GET/POST | `/orders` | List/create orders; creation uses `Idempotency-Key` |
| GET | `/orders/by-tables` | Orders grouped by table |
| GET | `/orders/:id` | Order detail |
| PATCH | `/orders/:id/status` | Order status |
| PATCH | `/orders/:id/items/:itemId/status` | Item-level kitchen status |
| POST | `/orders/:id/cancel` | Cancel and reverse stock |
| POST | `/orders/:id/link-table` | Attach an order to a table |
| POST | `/orders/:id/unlink-table` | Detach an order from a table |
| POST | `/orders/:id/transfer-table` | Transfer an order to another table |
| GET/POST | `/orders/:id/splits` | List/create split plans |
| POST | `/orders/:id/splits/:splitId/settle` | Record split settlement metadata |
| GET | `/kitchen/tickets` | Kitchen tickets with station/status filters |
| PATCH | `/kitchen/tickets/:id` | Update ticket status |

### Payments, GST, and receipts

| Method | Path | Description |
| --- | --- | --- |
| POST | `/payments` | Record a payment with `Idempotency-Key` replay protection |
| GET | `/payments/order/:orderId` | Payments for an order |
| POST | `/payments/refund` | Refund with `payments.refund` permission and `Idempotency-Key` |
| GET/POST | `/payments/tax-configs` | Tax configuration |
| PUT | `/payments/tax-configs/:id` | Update tax configuration |
| GET | `/payments/refunds` | Refund history |
| GET/POST | `/discounts` | Discounts (owned by the customers service) |
| GET | `/invoices/:id` | Invoice detail |
| GET | `/invoices/order/:orderId` | Invoice for an order |
| GET | `/invoices/:id/pdf?format=a4\|58mm\|80mm` | GST invoice PDF |
| GET | `/invoices/:id/receipt?format=58mm\|80mm` | UTF-8 ESC-POS-ready plain text |
| GET | `/invoices/:id/share/whatsapp` | WhatsApp share URL |

Receipt label overrides can be passed with the `labels` query parameter as JSON, or selected with the
`Accept-Language` header. Tamil PDFs use bundled Noto Sans Tamil fonts; plain-text thermal receipts
remain Unicode. `placeOfSupply`, `hsnSac`, and `phone` are optional query parameters.

### Inventory, customers, and staff

| Method | Path | Description |
| --- | --- | --- |
| GET/POST | `/ingredients` | Ingredient CRUD |
| PUT/DELETE | `/ingredients/:id` | Ingredient CRUD |
| GET | `/ingredients/inventory` | Current stock by branch |
| POST | `/ingredients/inventory/adjust` | Adjust stock |
| POST | `/ingredients/inventory/set` | Set absolute stock |
| GET/POST | `/ingredients/suppliers` | Suppliers |
| GET/POST | `/ingredients/purchase-orders` | Purchase orders |
| POST | `/ingredients/batches` | Create a branch-scoped batch (`inventory.manage`) |
| GET | `/ingredients/batches` | List batches; filters `branchId`, `ingredientId`, `includeConsumed` |
| GET | `/ingredients/batches/expiring` | Expiring lots; filters `branchId`, `days`, `includeExpired` |
| GET | `/ingredients/batches/:id/usage` | Batch usage ledger |
| POST | `/ingredients/batches/:id/usage` | Record `USAGE`, `WASTAGE`, or `SPOILAGE` atomically |
| GET/POST | `/customers` | Customer CRUD |
| GET/PUT/DELETE | `/customers/:id` | Customer CRUD |
| POST | `/customers/:id/loyalty` | Loyalty ledger transaction |
| POST | `/customers/feedback` | Customer feedback |
| GET/POST | `/users` | Staff CRUD |
| PUT/DELETE | `/users/:id` | Staff CRUD |
| GET | `/users/roles` | Roles and permissions |
| GET/POST | `/users/shifts` | Shifts |
| PUT | `/users/shifts/:id` | Update shift |
| GET | `/users/attendance` | Attendance records |
| POST | `/users/attendance/clock-in` | Clock in; duplicate open attendance is rejected |
| POST | `/users/attendance/:id/clock-out` | Clock out; invalid state is rejected |

### Reports

| Method | Path | Description |
| --- | --- | --- |
| GET | `/reports/dashboard` | Dashboard metrics; accepts `from`, `to`, `branchId`, `categoryId` |
| GET | `/reports/{sales,inventory,staff}` | Summary JSON; `format=csv\|xlsx\|pdf` downloads a file |
| GET | `/reports/{sales,inventory,staff}/paged` | Filtered, paginated records |
| GET | `/reports/{sales,inventory,staff}/export?format=csv\|xlsx\|pdf` | Dedicated export endpoint (`reports.export`) |

Filters include date range, branch, category, item/staff, status, search text, page, page size, and
sorting where applicable. CSV uses UTF-8 with a BOM; XLSX is generated with a dependency-free OOXML
writer and preserves Tamil text. PDF tables use safe placeholders for standard fonts and embed the
exact UTF-8 rows as a CSV attachment.

## Conventions

- Nest DTO validation and shared Zod schemas validate write requests where a schema exists.
- Mutating requests should send `Idempotency-Key: <uuid>`; the api-client adds one automatically.
- Refund idempotency is enforced at the HTTP controller in both Nest and Express adapters. A replay
  returns the original response and an `Idempotent-Replayed: true` header on Express.
- Shared contracts use integer minor units (paise). The REST boundary also accepts decimal strings or
  numbers, and Prisma stores money as `Decimal`. Decimal fields are serialized as strings by Nest and
  numbers by the legacy Express adapter; convert before arithmetic (`toNumber()` in tests/utilities).
- Cancellation and full refund call `reverseOrderStock()`. A matching `StockAdjustment` keyed by
  `ORDER_REVERSAL:<orderId>` prevents double-crediting stock.
- Errors use `{ message, code?, details? }` in Nest and `{ error }` in the legacy Express adapter.

## Socket.IO events

Clients join `branch:<branchId>` with `join:branch` and `kitchen:<branchId>` with `join:kitchen`.

| Event | Direction | Payload |
| --- | --- | --- |
| `order:new` | server → branch/kitchen rooms | Full order summary |
| `order:updated` | server → branch/kitchen rooms | Updated order or `{ id, status }` |
| `ticket:updated` | server → branch/kitchen rooms | Updated kitchen ticket |
