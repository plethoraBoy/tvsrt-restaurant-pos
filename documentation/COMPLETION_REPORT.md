# Navigation and Commercial POS Modernization — Completion Report

**Date:** 2026-11-22  
**Scope:** `restaurant-pos/` active Next.js web app, Nest gateway, shared packages, and documentation. The repository-root marketing site and legacy `frontend/`, `mobile/`, and `desktop/` roots were out of scope.  
**Status:** Implementation, validation, and live browser QA are complete. All work remains **uncommitted** in the worktree (36 changed/new paths: 18 modified, 18 new). No commit, push, review, or merge was performed.

## 1. Outcome

The existing POS application was reorganized into a commercial ERP-style shell with exactly 11 primary navigation groups, eight layout modes, permission-aware links, global search, saved pages, live operational notifications, branch context, connectivity status, and direct integration with the existing Theme Designer. No route was rebuilt, duplicated, or invented: the original 31 page routes, localized `/en` and `/ta` URLs, hash contracts, backend guards, and working business modules were preserved.

The visual direction follows the selected **light-based, full-contrast violet** palette. The main application can switch between light, dark, and system appearance, while the navigation surface remains light and readable in every mode. A new transparent surface option is available without adding a new color-token category.

## 2. Delivered scope

### 2.1 Navigation registry

The authoritative registry is `apps/web/src/config/navigation.ts`. The rendered English groups are exactly:

| ID | Required group label | Representative destinations |
|---|---|---|
| `overview` | OVERVIEW | Dashboard, Notifications |
| `service` | SERVICE & SALES | POS Terminal, Orders, Pending Orders |
| `operations` | RESTAURANT OPERATIONS | Tables, Reservations, Drafts |
| `kitchen` | KITCHEN & MENU | Kitchen Display, Preparing Orders, Menu, Recipes, Stations |
| `inventory` | INVENTORY & PROCUREMENT | Inventory, Stock Levels, Batches, Suppliers, Goods Receiving, Purchase Orders, Wastage |
| `customers` | CUSTOMERS & MARKETING | Customers, Loyalty |
| `workforce` | PEOPLE & WORKFORCE | Staff, Shifts |
| `finance` | FINANCE & ACCOUNTING | Invoices, Refunds, Discounts, Taxes |
| `reports` | REPORTS & ANALYTICS | Reports, All Summaries, Analytics |
| `business` | BUSINESS MANAGEMENT | Branches, Business Settings |
| `system` | SYSTEM & ADMINISTRATION | Settings, Audit, Admin, Mobile, Backend |

User-defined Theme Builder sections are injected on top of the registry using `custom-section-${string}` IDs. They are not new routes.

### 2.2 Layouts and responsive behavior

| Mode | Verified behavior |
|---|---|
| `standard` | 264 px sidebar, grouped labels, `data-nav-layout="standard"` |
| `compact` | 76 px icon rail, labels exposed to assistive technology with 37 visually hidden labels |
| `floating` | Floating sidebar with 14 px corner radius |
| `expanded` | Full-width navigation at 264 px |
| `horizontal` | Sidebar hidden, two primary navigation regions, 74 top-level links |
| `topDropdown` | Sidebar hidden, two primary navigation regions, 22 group triggers, 37 top-level links |
| Mobile `bottom` | 390 px: hidden off-canvas aside, five-column bottom bar with Dashboard, POS Terminal, Orders, Kitchen Display, and More; More opens a 288 px drawer with 38 links |
| Mobile `drawer` | Bottom bar absent; menu button opens the full drawer; selection persists after reload |
| Tablet | At 768 px the sidebar is static/flex at 264 px, with no bottom bar or menu button |

All desktop selections, mobile mode, collapse state, expanded groups, surface, favorites, pinned pages, and recent pages persist under `pos_navigation_v1`.

### 2.3 Shell capabilities

- **Search:** global palette reachable from the topbar and Ctrl/Cmd+K; searches screen names and permission-gated records from orders, customers, menu items, and inventory. Keyboard flow verified: ArrowDown changes selection, Enter navigates, Escape closes, and Enter toggles focused groups.
- **Saved pages:** Add to favorites, Pin page, Favorites, Pinned, Recent, and Saved Pages. Theme Builder → Layout → Navigation layout → **Reset saved pages** clears favorites, pinned pages, and recent pages while keeping layout choices. Recent repopulates the current page by design.
- **Notifications:** dialog derives alerts from real `/reports/dashboard` low stock, `/kitchen/tickets`, expiring ingredient batches, the real offline queue, and `navigator.onLine`. Dismissal is local UI state in `pos_notification_dismissed_v1`; it never claims backend read status.
- **Connectivity:** badge combines browser online state with the offline queue snapshot. Forcing offline produced `data-connectivity="offline"`, an `Offline` badge, and a `Sync failed — will retry` notification.
- **Branch/context:** branch selector and dynamic business name from `GET /settings?key=restaurant_name`, then active branch `restaurant?.name`, then `app.name`. Live QA showed `The Skyview Rooftop`.
- **Permission visibility:** client navigation hides unauthorized destinations; backend `JwtAuthGuard` and `PermissionsGuard` remain authoritative. `superadmin` sentinel protects admin/mobile/backend entries, `reservations` uses `tables.view`, and `taxes`/`discounts` use `settings.manage`.

### 2.4 Theme Designer integration

Navigation controls live inside the existing Theme Builder at **Layout → Navigation layout**:

- Desktop layout: Standard, Compact, Floating, Expanded, Horizontal, Top dropdown
- Mobile navigation: Drawer, Bottom bar
- Navigation surface: Solid, Transparent
- Reset saved pages

Transparent mode applies 88% of `--theme-navigation-bg` (falling back to `--sidebar`) plus a 12 px blur to `.sidebar`, the top navigation, and the mobile bottom bar. No new `ThemeColorKey`, color category, duplicate theme page, or standalone theme screen was introduced.

### 2.5 Backend integration framework

A configuration-driven, **disabled-by-default** framework was added:

- `backend/src/config/integrations.ts` validates opt-in providers and fails fast on missing or placeholder credentials.
- `backend/src/integrations/*` provides provider adapter boundaries, raw-body HMAC verification, constant-time WhatsApp challenge verification, timestamp tolerance, event deduplication, and audit hooks.
- `POST /api/integrations/webhooks/whatsapp` and `POST /api/integrations/webhooks/payments` verify and acknowledge events with `{ received: true, duplicate, applied: false }`; they do not change order, payment, table, invoice, or loyalty state.
- `GET /api/integrations/status` exposes a secret-free capability snapshot behind `settings.view`.
- Raw request bytes are attached in `backend/src/nest/main.ts` before signature verification.

No real PSP adapter exists. Any `PAYMENTS_PROVIDER` other than `none` currently fails validation until an explicit adapter is implemented.

## 3. Verification

### 3.1 Automated gates

| Gate | Command | Result |
|---|---|---|
| Typecheck | `yarn typecheck` | PASS |
| Lint | `yarn lint` | PASS |
| Unit/integration suite | `yarn test` | PASS — **85 test files / 435 tests** |
| i18n catalogs/usage | `yarn i18n:audit` | PASS — catalogs match (1,284 keys); 772 static keys, 23 dynamic namespaces |
| Dependency security | `yarn security:audit` | PASS — `No audit suggestions` |
| Full monorepo build | `yarn build` | PASS — backend, desktop, mobile, web, and frontend bundle; one pre-existing >500 kB legacy frontend chunk warning |
| Web production build | `yarn workspace @restaurant-pos/web build` | PASS — 65 static pages generated; standalone server prepared at `.next/standalone/apps/web/server.js` |

`yarn test` workspace totals: backend 27/138, web 37/202, desktop 6/15, hardware 5/29, receipts 4/10, and six other packages 6/41 (files/tests).

### 3.2 Live browser QA

Run against `http://localhost:3004/en` with backend health at `http://localhost:4000/health`.

| User | Root landing | Groups / links | Denied `/en/admin/backend` |
|---|---|---:|---|
| `cashier@pos.com` | `/en` | 7 / 14 | No-permission panel |
| `waiter@pos.com` | `/pos` | 4 / 9 | No-permission panel |
| `kitchen@pos.com` | `/pos` | 3 / 7 | No-permission panel |
| `inventory@pos.com` | `/en` | 4 / 14 | No-permission panel |
| `manager@pos.com` | `/en` | 11 / 34 | No-permission panel |
| `admin@pos.com` | `/en` | 11 / 38 | Allowed |

Non-dashboard roles landing on `/en` or `/ta` are redirected to their first permitted screen. Denied deep links retain the explicit no-permission panel with a link to the first permitted screen.

Additional live checks:

- All 11 English group labels and counts rendered; Tamil rendered all 11 translated groups.
- Surface switching produced `data-nav-surface="transparent"`, `color(srgb 1 1 1 / 0.88)`, and `backdrop-filter: blur(12px)`; selecting Solid restored the default, and both survived reload.
- Desktop layout, mobile mode, and surface changes made in Theme Builder persisted after reload.
- Notification dismissal wrote `["sync"]`, persisted after reload, and dimmed the alert without changing a backend read flag.
- Theme modes: light app background `rgb(248,250,252)`; dark app background `rgb(15,23,42)`; sidebar remained white in both; system mode resolved to dark.
- Reset saved pages cleared favorites, pinned pages, and recent pages; layout settings remained unchanged.
- Browser was reset to `admin@pos.com`, Super Admin, `/en`, `standard` / `bottom` / `solid`, with empty favorites/pinned state and no dismissed notifications.

### 3.3 Localization review

- 38 new keys were added to each of `en.json` and `ta.json`: no missing counterparts and no identical English/Tamil values among the new keys.
- 12 new Theme Builder labels/options were added: no identical English/Tamil values.
- Tamil shell and Theme Builder controls were rendered and checked, including `வழிசெலுத்தல் அமைப்பு`, `டெஸ்க்டாப் அமைப்பு`, `மொபைல் வழிசெலுத்தல்`, and `வழிசெலுத்தல் மேற்பரப்பு`.
- This review covers newly introduced strings only; a full human review of all pre-existing catalog entries remains a separate task.

## 4. Preservation and scope boundaries

- 31 page routes preserved: 30 app pages plus `/[locale]/login`; 5 local API handlers unchanged.
- 38 static navigation entries preserved, 37 route-bearing; no built-in navigation entry points to a missing page file.
- No duplicate page, route, dummy screen, fake statistic, or hardcoded financial value was added.
- Existing hash contracts preserved: `/orders#PENDING`, `/orders#PREPARING`, `/inventory#...`, `/reports#summary`, and `/#custom-<id>`.
- `/inventory#purchaseOrders` remains goods receiving; `/purchase-orders` remains PO CRUD.
- No schema, migration, seed data, auth contract, or dependency was added or changed for this milestone.
- Backend guards remain authoritative; the client-side denied-route guard is a navigation aid, not a security boundary.

## 5. Pending integrations and business gaps

These are real, documented limitations and are deliberately not represented by dummy navigation or placeholder pages.

### Integrations

- **WhatsApp Business Cloud API:** not configured. Current behavior is only an `https://wa.me/...` share URL; no send, templates, delivery receipts, or inbound reply flow.
- **Real payment gateway:** not configured and no adapter exists. Card and UPI remain record-and-confirm workflows with no authorization, capture, settlement, or tokenization.
- **Webhook business effects:** deliberately absent. Events are verified, deduplicated, audited, and acknowledged with `applied: false`.
- **Durable outbox/reconciliation:** pending. In-memory deduplication is process-local and must be replaced with Redis or a database-backed store before multi-instance production use.
- **Push notifications:** no provider configured; Expo Go does not provide production push.
- **Secrets manager:** pending; production credentials must be injected from an external secret store.

### Business capability gaps

- No full accounting ledger, cash reconciliation, P&L, balance sheet, or general ledger.
- No persisted tender or `changeDue` fields; cash change is displayed but not stored.
- No supplier payments or accounts payable.
- No automatic FIFO/FEFO batch consumption.
- No backend PO receiving-status lifecycle updates.
- No coupons or promotional-code engine.
- No automatic loyalty earn/redeem on completed sales; configuration and manual adjustments exist.
- No payroll, payslips, leave workflow, or hiring/onboarding.
- No delivery driver tracking, proof of delivery, or voice ordering.
- No automated backups, offsite storage, or verified restore drills; only manual `yarn backup:db` exists.
- `/pos?draft=<key>` is emitted but still has no consumer.
- Theme Builder custom-section hrefs are syntax-checked but not validated against the route inventory.
- Legacy Express surface (`backend/src/server.ts` and `backend/src/routes/*`) still has inconsistent guards and must be removed or contained.

## 6. Known issues and test boundaries

- The frontend Vite bundle emits a pre-existing >500 kB chunk warning; it is not caused by this navigation work.
- Recent pages intentionally repopulate with the current route after `Reset saved pages`; this is by design, not a failed reset.
- `Mark all read` in the notification dialog is a local dismissal operation, not a backend read-status mutation.
- Full negative HTTP RBAC matrix and live 429 saturation were not executed; unit metadata tests and existing gateway guards cover the implemented controls.
- Live production startup with real secrets, CORS, and webhook credentials was not executed.
- Mobile is a native Expo UI, not a WebView; web, mobile, desktop, and legacy offline queues remain separate implementations.
- `REPORT.md` contains older, stale test totals (`35 files / 189 tests`); use this report and the current command output for final figures.
- `database/schema.prisma` and `database/schema.postgres.prisma` are stale; `backend/prisma/schema.prisma` is the only authoritative schema.

## 7. Recommendations

1. Implement a real PSP adapter and webhook-to-business-state pipeline with amount/currency/order verification, reconciliation, and durable idempotency before enabling live payments.
2. Replace process-local webhook deduplication with Redis or a database table, then add multi-instance replay tests.
3. Complete WhatsApp Business Cloud integration with approved EN/TA templates, consent/opt-out handling, delivery receipts, and audited send attempts.
4. Contain or delete the legacy Express surface so there is only one guarded runtime entrypoint.
5. Run the full negative HTTP RBAC matrix across all roles and endpoints, plus a live rate-limit saturation test.
6. Add scheduled encrypted backups, offsite storage, restore drills, centralized monitoring, and production secret rotation.
7. Either consume `/pos?draft=<key>` in the POS terminal or stop emitting the link, and validate custom theme hrefs against the route inventory.
8. Complete the business gaps that are actually required for deployment—accounting, supplier payments, FIFO/FEFO, loyalty automation, and payroll—through reviewed migrations and real routes only.
9. Perform a full human EN/TA translation-quality pass over pre-existing catalog entries.

## 8. Evidence and key files

- `documentation/NAVIGATION_ROUTE_MAP.md` — route inventory, 11-group registry, layout contracts, audit resolutions
- `documentation/MISSING_MODULE_INVENTORY.md` — implemented vs. pending capability inventory
- `documentation/INTEGRATIONS.md` — integration framework, configuration, status, and acceptance gates
- `apps/web/src/config/navigation.ts` — authoritative navigation registry
- `apps/web/src/components/layout/AppLayout.tsx` — primary shell and all layout renderers
- `apps/web/src/store/navigationStore.ts` — persisted navigation state
- `apps/web/src/components/layout/NavSearchDialog.tsx` — global search and entity results
- `apps/web/src/components/layout/NotificationCenterDialog.tsx` — operational alert center
- `apps/web/src/components/layout/BranchSelector.tsx` — branch context
- `apps/web/src/components/layout/ConnectivityBadge.tsx` — online/offline status
- `apps/web/src/hooks/useNotificationCenter.ts`, `useConnectivity.ts` — live alert and connectivity derivation
- `apps/web/src/components/settings/NavigationLayoutControls.tsx` — Theme Builder controls
- `backend/src/config/integrations.ts`, `backend/src/integrations/*` — opt-in integration framework
- `apps/web/tests/layout/navigation-config.test.ts`, `navigation-store.test.ts`, `appLayout.test.tsx` — navigation regressions
- `backend/tests/integrations.test.ts` — configuration, signature, challenge, and dedup coverage
