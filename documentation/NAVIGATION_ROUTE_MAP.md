# Navigation and route map

Scope: active Next.js application under `apps/web/src/app`. This map records the application as found during the Phase 0 audit and the navigation implemented in this phase. The repository-root marketing `app/` and the legacy `mobile/` and `desktop/` trees are out of scope;
the legacy `frontend/` tree was removed on 2026-11-25.

## Route model

- All localized UI routes live under `apps/web/src/app/[locale]`.
- `(app)` is a Next.js route group and is not part of the URL.
- Effective URL shape: `/{locale}{route}` with `en` and `ta`; default locale is `en`.
- Locale routing is handled by `apps/web/src/proxy.ts` (this Next.js version uses `proxy.ts`, not `middleware.ts`).
- `apps/web/src/app/[locale]/layout.tsx` validates the locale and calls `notFound()` for unsupported values.
- `apps/web/src/app/[locale]/(app)/layout.tsx` and `apps/web/src/app/[locale]/(app)/admin/layout.tsx` implement client-side route guards. The backend API guards remain authoritative.
- There are 31 page routes: 30 app pages plus `/[locale]/login`.
- There are 5 local API route handlers; all other `/api/*` traffic is proxied to the backend by `next.config.ts`.

## Page routes

| Route | Page file | Implemented module |
|---|---|---|
| `/[locale]/` | `apps/web/src/app/[locale]/(app)/page.tsx` | Live dashboard: reports, period comparison, low stock, active KOT tickets, top products, recent transactions, custom sections |
| `/[locale]/pos` | `apps/web/src/app/[locale]/(app)/pos/page.tsx` | POS billing terminal, cart, menu, order submission, offline queue, held drafts |
| `/[locale]/orders` | `apps/web/src/app/[locale]/(app)/orders/page.tsx` | Order queue, detail, status updates, payment action, invoice lookup; status selected by hash |
| `/[locale]/reservations` | `apps/web/src/app/[locale]/(app)/reservations/page.tsx` | Reservation CRUD and status updates |
| `/[locale]/tables` | `apps/web/src/app/[locale]/(app)/tables/page.tsx` | Floors, table positions/status, transfer, merge/unmerge, split billing |
| `/[locale]/drafts` | `apps/web/src/app/[locale]/(app)/drafts/page.tsx` | POS draft sync, inspect, resume, delete |
| `/[locale]/kitchen` | `apps/web/src/app/[locale]/(app)/kitchen/page.tsx` | Branch-scoped KOT board and ticket status updates |
| `/[locale]/menu` | `apps/web/src/app/[locale]/(app)/menu/page.tsx` | Categories, items, variants/add-ons, branch pricing, scheduling, CSV controls |
| `/[locale]/recipes` | `apps/web/src/app/[locale]/(app)/recipes/page.tsx` | Recipe CRUD and recipe costing |
| `/[locale]/stations` | `apps/web/src/app/[locale]/(app)/stations/page.tsx` | Kitchen station CRUD |
| `/[locale]/inventory` | `apps/web/src/app/[locale]/(app)/inventory/page.tsx` | Inventory workspace with hash-selected ingredient/stock/batch/supplier/receiving tabs |
| `/[locale]/purchase-orders` | `apps/web/src/app/[locale]/(app)/purchase-orders/page.tsx` | Purchase-order creation and list |
| `/[locale]/waste` | `apps/web/src/app/[locale]/(app)/waste/page.tsx` | Waste/spoilage records linked to stock batches |
| `/[locale]/customers` | `apps/web/src/app/[locale]/(app)/customers/page.tsx` | Customer CRUD/search, profile, feedback, loyalty redemption |
| `/[locale]/loyalty` | `apps/web/src/app/[locale]/(app)/loyalty/page.tsx` | Loyalty configuration |
| `/[locale]/staff` | `apps/web/src/app/[locale]/(app)/staff/page.tsx` | Staff/user CRUD, roles, branch assignment, attendance, performance |
| `/[locale]/shifts` | `apps/web/src/app/[locale]/(app)/shifts/page.tsx` | Shift CRUD |
| `/[locale]/invoices` | `apps/web/src/app/[locale]/(app)/invoices/page.tsx` | Invoice list, PDF/receipt/share actions |
| `/[locale]/refunds` | `apps/web/src/app/[locale]/(app)/refunds/page.tsx` | Refund eligibility, request, list |
| `/[locale]/discounts` | `apps/web/src/app/[locale]/(app)/discounts/page.tsx` | Discount CRUD |
| `/[locale]/taxes` | `apps/web/src/app/[locale]/(app)/taxes/page.tsx` | GST/SGST/IGST/service-charge configuration |
| `/[locale]/reports` | `apps/web/src/app/[locale]/(app)/reports/page.tsx` | Reports, summary, sales, inventory, staff reports, exports, chart |
| `/[locale]/analytics` | `apps/web/src/app/[locale]/(app)/analytics/page.tsx` | Analytics panels and reorder alerts |
| `/[locale]/branches` | `apps/web/src/app/[locale]/(app)/branches/page.tsx` | Branch CRUD |
| `/[locale]/business-settings` | `apps/web/src/app/[locale]/(app)/business-settings/page.tsx` | Key/value business settings |
| `/[locale]/settings` | `apps/web/src/app/[locale]/(app)/settings/page.tsx` | Profile, sync status, locale and theme switcher |
| `/[locale]/audit` | `apps/web/src/app/[locale]/(app)/audit/page.tsx` | Audit-log search/filter/list |
| `/[locale]/admin` | `apps/web/src/app/[locale]/(app)/admin/page.tsx` | Role and permission administration |
| `/[locale]/admin/mobile` | `apps/web/src/app/[locale]/(app)/admin/mobile/page.tsx` | Mobile app deployment helper |
| `/[locale]/admin/backend` | `apps/web/src/app/[locale]/(app)/admin/backend/page.tsx` | Development backend controls and API tester |
| `/[locale]/login` | `apps/web/src/app/[locale]/login/page.tsx` | Login and password reset request/verify/done |

## Local API route handlers

| Route | Method | Purpose |
|---|---|---|
| `/api/mobile/config` | GET | Mobile APK URL, LAN origin, backend origin |
| `/api/dev/backend/spec` | GET | Proxies backend Swagger JSON; development token required |
| `/api/dev/backend/status` | GET | Backend status and API-tester write opt-in |
| `/api/dev/backend/start` | POST | Starts managed backend; development only |
| `/api/dev/backend/stop` | POST | Stops managed backend; development only |

Shared helper: `apps/web/src/app/api/dev/backend/_lib/dev-control-access.ts`.

## Navigation registry as implemented

Authoritative registry: `apps/web/src/config/navigation.ts`.
Renderer/dynamic group injection: `apps/web/src/components/layout/AppLayout.tsx`.
Search palette: `apps/web/src/components/layout/NavSearchDialog.tsx`.
Persisted personal state: `apps/web/src/store/navigationStore.ts` (`pos_navigation_v1`).
Notification center: `useNotificationCenter.ts` + `NotificationCenterDialog.tsx`.
Theme-builder layout controls: `NavigationLayoutControls.tsx`.

| ID | Required group label | Entries |
|---|---|---|
| `overview` | OVERVIEW | `dashboard` `/`, `notifications` action-only |
| `service` | SERVICE & SALES | `pos` `/pos`, `orders` `/orders`, `pendingOrders` `/orders#PENDING` |
| `operations` | RESTAURANT OPERATIONS | `tables`, `reservations`, `drafts` |
| `kitchen` | KITCHEN & MENU | `kitchen`, `preparingOrders` `/orders#PREPARING`, `menu`, `recipes`, `stations` |
| `inventory` | INVENTORY & PROCUREMENT | `inventory`, `stockLevels`, `batches`, `suppliers`, `purchaseOrders` receiving, `purchaseOrderManagement` `/purchase-orders`, `waste` |
| `customers` | CUSTOMERS & MARKETING | `customers`, `loyalty` |
| `workforce` | PEOPLE & WORKFORCE | `staff`, `shifts` |
| `finance` | FINANCE & ACCOUNTING | `invoices`, `refunds`, `discounts`, `taxes` |
| `reports` | REPORTS & ANALYTICS | `reports`, `allSummaries` `/reports#summary`, `analytics` |
| `business` | BUSINESS MANAGEMENT | `branches`, `businessSettings` |
| `system` | SYSTEM & ADMINISTRATION | `settings`, `audit`, `admin`, `mobile`, `backend` |
| `custom` | User-defined theme sections; absent by default | Dynamic, sanitized internal hrefs |

Mobile primary navigation IDs: `dashboard`, `pos`, `orders`, `kitchen`. Mobile secondary navigation is available as either a drawer or a bottom bar.

Implemented navigation layouts: `standard`, `compact`, `floating`, `expanded`, `horizontal`, `topDropdown`, plus mobile `drawer` and `bottom`. Navigation surface is `solid` (default) or `transparent`; transparent keeps the configured `--theme-navigation-bg` token at 88% opacity with a blur, so the light full-contrast palette remains readable. Layout, collapse state, expanded groups, surface, favorites, pinned pages and recent pages persist locally under `pos_navigation_v1`. Theme Builder → Layout → Navigation layout → **Reset saved pages** clears favorites, pinned pages and recent pages while leaving layout choices intact; the current page is repopulated into Recent by design. Navigation search covers registered screens and permission-gated records from orders, customers, menu items and inventory.

Denied-route behavior: denied deep links keep the explicit no-permission panel with a link to the first permitted screen. A denied root landing (`/en` or `/ta`) redirects straight to that first permitted screen, so roles without dashboard access are never stranded.

## Hash and query contracts

- `/orders#PENDING` and `/orders#PREPARING` select order status tabs.
- `/inventory#stock`, `#batches`, `#suppliers`, `#purchaseOrders` select inventory tabs.
- `/reports#summary` targets the `id="summary"` section.
- `/#custom-<id>` targets sections rendered by `CustomSections.tsx`.
- `useHash` patches `history.pushState` and `replaceState` so hash navigation stays in sync with active nav state.
- `/pos?draft=<key>` is emitted by `DraftsPanel.tsx` but not consumed anywhere; classified as a broken deep link.

## Duplicates and aliases

- Same page with multiple hash entries: `/orders`, `/orders#PENDING`, `/orders#PREPARING`.
- Same page with multiple hash entries: `/inventory`, `#stock`, `#batches`, `#suppliers`, `#purchaseOrders`.
- `/reports` and `/reports#summary` are aliases.
- `/inventory#purchaseOrders` is goods receiving; `/purchase-orders` is PO CRUD. Both are real and preserved.
- `/en/...` and `/ta/...` are locale aliases of the same page tree.
- Theme-builder custom sections can duplicate built-in destinations; search deduplicates by destination, the sidebar does not.

## Audit findings and resolution

1. `/pos?draft=<key>` still has no consumer and does not resume a draft. **Remaining gap; no fake link was added.**
2. The notification dialog is no longer a static “all caught up” message. It derives alerts from low stock, kitchen tickets, expiring batches, connectivity and the offline queue; dismissal is local UI state only and is never presented as backend read status. **Resolved.**
3. Theme-builder custom section hrefs are syntax-checked but are not validated against the route inventory. **Remaining gap.**
4. `/admin`, `/admin/mobile` and `/admin/backend` now use the `superadmin` sentinel so they are hidden unless the client-side permission layer reports a super admin; backend guards remain authoritative. **Resolved.**
5. Reservations now use `tables.view`, matching backend endpoint guards. **Resolved.**
6. `taxes` and `discounts` now use `settings.manage`, matching backend mutation guards; the discounts page uses the same permission. **Resolved.**
7. No built-in navigation entry points to a missing page file. **Verified unchanged.**
8. All 11 required groups are present, with exact English labels and stable IDs; no duplicate routes were introduced. **Implemented.**
