# Feature inventory — regression checklist (baseline 2026-11-22)

Source: route files under `apps/web/src/app/[locale]`, active components, and the runtime route map
printed by the Nest gateway. "As found" includes earlier uncommitted redesign work. This is the list
used for the final regression check; losing any item below is a regression.

## Application shell and cross-cutting

- Staff login with email/password, show/hide password, redirect to `/{locale}`; logout from sidebar
  and user menu.
- English and Tamil locales (`en`, `ta`) with locale switcher; `/ta` renders Tamil title and UI.
- Sidebar with Service / Operations / Business groups, expandable groups, collapse control with
  tooltips, active states, mobile drawer.
- Topbar with breadcrumb/page label, global search (Ctrl/⌘K), quick actions, notifications, branch,
  clock, language, appearance (light/dark/system), theme builder drawer, design controls, profile.
- Theme builder: presets, palette/design tokens, component tokens, accessibility/contrast controls,
  import/export, undo/redo, library, custom navigation sections.
- Persisted theme preference and no-flash boot script; offline queue status (`SyncStatus`).
- Toast notification region (F8), dialogs/sheets/context menus from `@restaurant-pos/ui`.

## Dashboard (`/`)

- Date-range and branch/category filters; KPI summary cards; period comparison; low-stock panel;
  kitchen ticket queue; best sellers; recent transactions table; custom dashboard sections.

## POS terminal (`/pos`)

- Product browsing by category, instant search, product grid with price/availability/variant info.
- Item customizer: variants, required/optional add-ons and modifiers, quantity, special instructions.
- Cart: add/increment/decrement/remove, edit modifiers/notes, item-level and order-level discounts,
  tax display, subtotal/total, clear cart with confirmation, held drafts (hold/resume/delete).
- Order type (dine-in/takeaway/delivery), table assignment, send to kitchen, order confirmation.
- Payment actions: cash with change, card, UPI, split payment per order splits, payment status,
  failed-payment handling/retry, receipt/invoice generation and print/share endpoints.
- Touch layout, POS stepper, keyboard search/Ctrl+K, offline queue with retry/backoff.

## Orders (`/orders`)

- Order list with status/type/payment status, detail view, print, cancel, status changes, table
  link/unlink/transfer, split billing and settlement, refund endpoint on backend.

## Kitchen (`/kitchen`)

- Kitchen board with incoming tickets, station filter, priority/prep time indicators, per-item and
  per-ticket status updates, sound toggle, live Socket.IO updates.

## Menu (`/menu`)

- Product and category CRUD, variants/add-ons editor, scheduling, branch-specific prices, image
  metadata and image upload, CSV import/export.

## Tables (`/tables`)

- Floor list/editor with drag positioning, add/edit/delete tables, availability/occupied/reserved
  states, merge/unmerge, transfer, split billing, table orders.

## Inventory (`/inventory`)

- Ingredient stock levels, low-stock alerts, stock adjust/set, suppliers, purchase orders and
  receiving, ingredient batches with expiry and usage history, inventory reports.

## Customers (`/customers`)

- Customer list/profile CRUD, search, order history, loyalty redemption, feedback capture.

## Staff (`/staff`)

- Staff records and roles, shifts, attendance clock-in/out, staff performance report.

## Reports (`/reports`)

- Sales, top items, payment breakdown, inventory and staff reports with charts, filters, paging and
  CSV export endpoints.

## Settings (`/settings`)

- Appearance/locale/theme controls, tax configuration (GET/POST/PUT), discount configuration,
  restaurant/branch settings where present, offline sync status.

## Backend API surface (runtime verified from gateway route map)

`/api/auth` (login/refresh/logout/me) · `/api/users` (+ roles, shifts, attendance) · `/api/branches`
· `/api/audit` · `/api/categories` · `/api/menu-items` (+ variants, add-ons, schedules,
branch prices, images) · `/api/menu-csv` · `/api/floors` (+ tables, layout, merge/transfer, position)
· `/api/orders` (+ status, items, cancel, links/transfer, splits/settle) · `/api/kitchen/tickets`
· `/api/payments` (+ refund, tax configs, discounts) · `/api/invoices` (+ PDF, receipt, WhatsApp)
· `/api/ingredients` (+ inventory, suppliers, purchase orders, batches) · `/api/customers`
(+ loyalty, feedback) · `/api/reports` (+ paged/export variants, dashboard) · `/api/reservations`.

## Not supported by current architecture (do not invent)

- Real payment gateway/PSP integration is not present in the default runtime; payments are recorded
  locally by the backend. Card/UPI are record-and-confirm workflows, not live acquisitions.
- No accounting ledger, supplier payments, or cash-drawer hardware integration in default runtime.
- No voice ordering, delivery-driver tracking, or loyalty program engine beyond point adjustments.
- Legacy `mobile/` and `desktop/` roots are duplicate implementations; the legacy Vite `frontend/`
  root was removed on 2026-11-25. Active targets are `apps/web`, `apps/mobile`, `apps/desktop`.
