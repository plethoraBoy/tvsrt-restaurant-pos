# Missing Module Inventory — Phase 0 Audit

**Date:** 2026-11-22  
**Scope:** `restaurant-pos/` monorepo (active web app `apps/web`, gateway/Nest backend, Expo mobile, Electron desktop). The repository-root marketing site and legacy duplicate roots are out of scope.  
**Basis:** Completed Phase 0 findings in `documentation/PHASE0_DISCOVERY.md`, `documentation/NAVIGATION_ROUTE_MAP.md`, `documentation/FEATURE_INVENTORY.md`, `documentation/API.md`, `docs/BUSINESS_FEATURE_ROADMAP.md`, `docs/audit/AUDIT_SUMMARY.md`, and `REPORT.md`.  
**Purpose:** Record, per required primary group, what is really implemented versus what is absent or pending. This is an inventory, not a request to build the missing items.

## Audit basis and conventions

- **Implemented** entries are real, verified web routes or backend modules/endpoints. Web routes are listed without their locale prefix; the effective URL is `/{locale}{route}` with `en` and `ta`.
- **Pending** entries are capability gaps. They are deliberately described without route paths, screens, or navigation entries.
- The eleven primary groups below are the complete required set: OVERVIEW, SERVICE & SALES, RESTAURANT OPERATIONS, KITCHEN & MENU, INVENTORY & PROCUREMENT, CUSTOMERS & MARKETING, PEOPLE & WORKFORCE, FINANCE & ACCOUNTING, REPORTS & ANALYTICS, BUSINESS MANAGEMENT, SYSTEM & ADMINISTRATION.
- **No dummy routes were added.** No placeholder page, dead navigation entry, fake UI, or invented endpoint was created for any Pending item. This statement applies to every group below.
- No application source, schema, migration, test, or configuration file was changed to produce this inventory.

## OVERVIEW

**Implemented (verified)**

- Web `/` — live dashboard: report metrics, period comparison, low-stock panel, active kitchen tickets, best sellers, recent transactions, custom dashboard sections.
- Web `/login` — staff login and password reset request/verify/done.
- Application shell — sidebar groups, topbar, global search palette, theme/appearance switcher, theme builder, sync status, toasts and dialogs.
- Cross-cutting services — JWT auth with refresh rotation, audit log, idempotent writes, Socket.IO rooms, offline queue with retry/backoff, EN/TA locales.
- Active platform clients — Expo mobile shell and Electron desktop shell with their own offline persistence.

**Pending**

- Real notification center: the current notification dialog is an “all caught up” message, not a message inbox or delivery system.
- Real push notification delivery to mobile/desktop (no provider configured).
- Full negative HTTP RBAC matrix across every role/endpoint combination (explicitly UNTESTED in `REPORT.md`).
- Navigation/backend permission-key parity re-verification; Phase 0 flagged mismatches for `reservations`, `taxes`, and `discounts` navigation keys versus backend guards.
- `/pos?draft=<key>` deep link has no consumer; held drafts are not resumed from that URL.
- EN/TA catalog review for identical-value entries (see caveats).

**Dummy routes added: none.**

## SERVICE & SALES

**Implemented (verified)**

- Web `/pos` — product browsing/search, variants and add-ons, cart, item/order discounts, held drafts, order types, table assignment, kitchen send, split payment actions, receipt/invoice actions, offline queue.
- Web `/orders` (including `#PENDING` and `#PREPARING` tabs) — order queue, detail, status changes, cancellation, table link/unlink/transfer, payment action.
- Web `/reservations` — booking CRUD and status updates.
- Web `/tables` — floors, table positions and states, merge/unmerge, transfer, split billing.
- Web `/drafts` — held POS draft sync, inspect, resume, delete.
- Backend modules/routes — `orders`, `floors`, `reservations`, `pos-drafts`; `/api/orders` (+ status, item status, cancel, table links, splits/settle), `/api/floors` (+ tables, layout, merge/transfer), `/api/reservations`, `/api/pos-drafts`.

**Pending**

- Live payment acquisition/PSP integration (see caveats).
- Persisted tender and `changeDue` capture for cash transactions.
- Coupons and promotional code engine.
- Automated loyalty earn/redeem tied to completed sales (tracked under CUSTOMERS & MARKETING).
- Delivery dispatch/driver assignment and driver tracking.
- Voice ordering.
- Guest/QR self-ordering flow.

**Dummy routes added: none.**

## RESTAURANT OPERATIONS

**Implemented (verified)**

- Web `/tables` — floor list and drag-position layout, table CRUD, availability/occupied/reserved states, merge/unmerge, transfer, split billing, table-linked orders.
- Web `/reservations` — reservation CRUD and status updates.
- Web `/orders` — table link/unlink/transfer and split settlement.
- Backend `floors` and `reservations` modules, including `/api/floors/merge-groups`, `/api/floors/tables/merge`, `/api/floors/tables/unmerge`, `/api/floors/tables/layout`, `/api/floors/tables/:id/position`, `/api/floors/tables/:id/floor`, and `/api/reservations`.

**Pending**

- QR-code table ordering and guest self-service flow.
- Waiter/call-button service workflow.
- Real-time occupancy forecasting and table-turnover analytics.
- Delivery fleet operations, driver tracking, and proof-of-delivery.
- Kitchen printer failover/alerting for service disruptions.

**Dummy routes added: none.**

## KITCHEN & MENU

**Implemented (verified)**

- Web `/kitchen` — branch-scoped KOT board, station/status filters, per-item and per-ticket status updates, audio toggle, live Socket.IO updates.
- Web `/menu` — categories, items, variants/add-on groups, schedules, branch prices, image metadata, CSV import/export.
- Web `/recipes` — recipe CRUD and recipe costing.
- Web `/stations` — kitchen station CRUD.
- Backend modules/routes — `kitchen`, `kitchen-stations`, `menu`, `recipes`; `/api/kitchen/tickets`, `/api/menu-items` (+ variants, add-ons, schedules, branch prices, image metadata), `/api/categories`, `/api/menu-csv`, `/api/recipes`, `/api/kitchen/stations`.

**Pending**

- Automatic FIFO/FEFO batch selection and consumption at sale time (batch usage is recorded explicitly; expiry-first allocation is not automatic).
- Automated course firing and prep-time prediction.
- Native image upload/binary storage (current endpoints store URL/metadata, not uploaded file bytes).
- Menu engineering analytics beyond existing top-items and cost/margin reporting.

**Dummy routes added: none.**

## INVENTORY & PROCUREMENT

**Implemented (verified)**

- Web `/inventory` — hash-selected ingredient, stock, batch, supplier and receiving tabs; stock adjust/set; batch expiry and usage history.
- Web `/purchase-orders` — purchase-order creation and list.
- Web `/waste` — wastage/spoilage records linked to stock batches.
- Web `/analytics` — reorder alerts.
- Backend modules/routes — `inventory`, `waste`, `recipes`; `/api/ingredients`, `/api/ingredients/inventory[/adjust|/set]`, `/api/ingredients/suppliers`, `/api/ingredients/purchase-orders`, `/api/ingredients/batches` (+ expiring and usage ledger), `/api/waste`, `/api/inventory/reorder/alerts`.

**Pending**

- Automatic FIFO/FEFO consumption from `IngredientBatch` lots.
- Backend purchase-order receiving status updates (goods receipt lifecycle is not advanced by the backend).
- Supplier payments and supplier account statements.
- Automated purchase-order generation from reorder alerts (alerts are advisory).
- Approval workflow for receipts, price variances, and stock adjustments beyond current guards.

**Dummy routes added: none.**

## CUSTOMERS & MARKETING

**Implemented (verified)**

- Web `/customers` — customer CRUD/search, profile, order history, feedback, loyalty point adjustment.
- Web `/loyalty` — loyalty program configuration (earn/redeem rate, minimum redeem, expiry).
- Web `/analytics` — customer lifetime value and retention panels.
- Backend modules/routes — `customers`, `loyalty`; `/api/customers` (+ loyalty ledger, feedback), `/api/loyalty/config`.

**Pending**

- Automatic loyalty earn/redeem on order completion or payment; current behavior is manual point adjustment/configuration only.
- Coupons and discount-code campaigns.
- WhatsApp Business Cloud API messaging (only a `wa.me` share URL exists — see caveats).
- Segmented marketing campaigns, automated review requests, and consent/opt-out management.
- Real push notification campaigns.

**Dummy routes added: none.**

## PEOPLE & WORKFORCE

**Implemented (verified)**

- Web `/staff` — staff/user CRUD, roles, branch assignment, attendance, performance view.
- Web `/shifts` — shift CRUD and cash-up context.
- Web `/admin` — role and permission administration.
- Backend modules/routes — `users`, `roles`, `auth`; `/api/users` (+ roles, shifts, attendance, clock-in/out), `/api/roles`, `/api/permissions`, `/api/auth`.

**Pending**

- Payroll, salary components, statutory deductions, and payslips.
- Leave management, shift swaps, and approval workflows.
- Hiring/onboarding, document expiry tracking, and performance-review workflows.
- Full negative HTTP RBAC matrix for staff/admin endpoints (UNTESTED).

**Dummy routes added: none.**

## FINANCE & ACCOUNTING

**Implemented (verified)**

- Web `/invoices` — invoice list, GST PDF/receipt/WhatsApp-share actions.
- Web `/refunds` — refund eligibility, request, and list.
- Web `/discounts` — discount template CRUD.
- Web `/taxes` — GST/CGST/SGST/IGST and service-charge configuration.
- Payment actions inside `/pos` and `/orders`; cash-up context in `/shifts`.
- Backend modules/routes — `payments`, `settings`; `/api/payments` (+ order lookup, refund, tax configs, discounts), `/api/invoices` (+ PDF, receipt, WhatsApp share URL).

**Pending**

- Full accounting ledger, double-entry books, cash reconciliation, and P&L statements.
- Persisted tender and `changeDue` fields; cash change is displayed in the UI but not recorded in schema/API.
- Real PSP/payment acquisition; card and UPI are record-and-confirm only.
- Supplier payments and accounts payable.
- Cash-drawer hardware integration in the default runtime (HAL adapters are stubs/injectable writers).
- Automated GST return preparation and filing exports.

**Dummy routes added: none.**

## REPORTS & ANALYTICS

**Implemented (verified)**

- Web `/reports` (including `#summary`) — business summary, sales, inventory and staff reports, charts, filters, paging, CSV/XLSX/PDF exports.
- Web `/analytics` — analytics panels and reorder alerts.
- Web `/` dashboard — period comparison, low stock, ticket queue, best sellers, recent transactions.
- Backend `reports` module; `/api/reports/dashboard`, `/api/reports/{sales,inventory,staff}`, `/paged`, and `/export?format=csv|xlsx|pdf`.

**Pending**

- P&L, balance sheet, cash-flow statement, and general-ledger reports.
- Stock valuation and supplier-spend analytics.
- Scheduled/report-email delivery and dashboard subscriptions.
- Cross-branch consolidated accounting reporting.

**Dummy routes added: none.**

## BUSINESS MANAGEMENT

**Implemented (verified)**

- Web `/branches` — branch CRUD and multi-branch scoping context.
- Web `/business-settings` — server-backed key/value settings.
- Web `/settings` — profile, sync status, locale and appearance controls.
- Web `/audit` — audit-log search/filter/list.
- Web `/admin/mobile` — mobile deployment helper; `/admin/backend` — development backend controls and API tester (development-only).
- Backend modules/routes — `branches`, `settings`, `audit`, `roles`; `/api/branches`, `/api/settings`, `/api/audit`, `/api/roles`, `/api/permissions`.

**Pending**

- Multi-tenant/franchise partitioning beyond branch scoping.
- Contract, pricing-rule, and approval-workflow management.
- Automated scheduled backups and verified restore drills (only manual `yarn backup:db` today).
- Centralized monitoring, alerting, and log aggregation.
- Production deployment automation and documented schema rollback verification.
- `frontend/` was removed on 2026-11-25; containment of the remaining duplicate legacy surfaces
  (`mobile/`, `desktop/`) from active runtime consideration.

**Dummy routes added: none.**

## SYSTEM & ADMINISTRATION

**Implemented (verified)**

- Auth: `/api/auth` login, refresh (rotation with family revocation), logout, `/auth/me` (whitelisted public user payload).
- Security controls: bcrypt hashing, Helmet/CSP, explicit production CORS, production JWT secret validation, opt-in Swagger in production, rate limiting in the default gateway.
- Idempotency: shared `Idempotency-Key` convention, Redis/DB store with payload hashing, idempotent order/create/payment/refund paths.
- Audit: database-backed `AuditLog` and `/api/audit`.
- Infrastructure: Prisma/SQLite authoritative schema, migrations, optional Redis, Socket.IO rooms, offline sync engine, manual DB backup script.
- Developer tooling: dev control routes and Swagger-backed API tester (development-only, write opt-in).
- Hardware abstraction layer for printers, scanners, drawers and displays (adapters/stubs; not live device acquisition in the default runtime).

**Pending**

- Real push notification infrastructure.
- Automated backups, offsite storage, and restore verification.
- Legacy unguarded Express surface (`backend/src/server.ts` + `backend/src/routes/*`) is still a risk if alternate entrypoints are used; it must be guarded or removed from runtime.
- Full negative HTTP RBAC matrix and live 429 saturation test.
- Live production startup with real secrets/CORS and live payment webhook verification (see `documentation/INTEGRATIONS.md`).
- EN/TA identical-value catalog review.
- Toolchain drift reconciliation (multiple TypeScript/React versions, Express 4/5 skew, socket client skew).

**Dummy routes added: none.**

## Known caveats

These are current, verified limitations. They are not represented by placeholder routes or UI.

1. **Real PSP/payment acquisition absent.** The configuration/webhook framework exists but is disabled by default and has no real PSP adapter; all payments remain recorded locally.
2. **Card/UPI are record-and-confirm only.** Selecting card or UPI records a local payment after operator confirmation; there is no live authorization, capture, or settlement.
3. **No tender/changeDue persisted.** Cash change is shown in the UI but there is no schema/API field for tender or change due; adding one is a protected contract change.
4. **No full accounting, cash reconciliation, or P&L.** Tax configs, invoices, refunds, and discounts exist; a general ledger and financial statements do not.
5. **No supplier payments.** Supplier records and purchase orders exist; paying suppliers is not implemented.
6. **No automatic FIFO/FEFO consumption.** Batches, expiry dates and a usage ledger exist; lot selection is not expiry-first/automatic.
7. **No backend PO receiving status updates.** Purchase orders can be created/listed; the receiving lifecycle is not advanced by the backend.
8. **Loyalty earn/redeem is not automatic.** Loyalty transactions and configuration exist but are not triggered by completed sales/payments.
9. **No coupons.** Discounts exist as templates; coupon codes/campaigns do not.
10. **No WhatsApp Cloud API business flow.** Only a `wa.me` share URL is built by `GET /api/invoices/:id/share/whatsapp` and `buildWhatsAppShareUrl`. The generic Cloud API adapter and signed webhook framework are implemented but disabled, and no template/message business flow consumes them.
11. **No payroll.** Staff, shifts, attendance and performance views exist; salary/payslip processing does not.
12. **No driver tracking or voice ordering.** Neither capability is present in any active client or backend.
13. **No real push notifications.** Mobile push requires a development client/EAS setup; no provider is configured or wired.
14. **Manual backups only.** `yarn backup:db` creates timestamped dumps; scheduling, offsite storage and restore drills are Pending.
15. **Legacy unguarded Express surface risk.** `backend/src/server.ts` plus `backend/src/routes/*` lack the default gateway's guards, branch scoping and audit; they are a risk for any alternate entrypoint.
16. **EN/TA identical-value review needed.** The i18n audit verifies key coverage/usage, not translation quality; locale entries with identical English and Tamil values require human review.

## Authoritative schema

- **Authoritative:** `backend/prisma/schema.prisma` — the only schema used by Prisma generate, migrate and backend test setup; declares the SQLite provider with `Decimal` money fields.
- **Not authoritative:** `database/schema.prisma` is a stale SQLite model set with `Float` money and older models; `database/schema.postgres.prisma` is a PostgreSQL provider example that diverges from the authoritative model set and is not wired into standard scripts.
- Do not copy either `database/` schema over `backend/prisma/schema.prisma` without a reviewed migration and a verified backup. Any new model implied by a Pending item must go through a forward migration against the authoritative schema.

## No dummy routes were added

This audit added documentation only. It did not add a route, navigation entry, page, button, API handler, or schema field. Every Pending item above describes an absent capability; none is represented by a fake surface. No commits were made.
