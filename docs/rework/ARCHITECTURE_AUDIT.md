# Architecture / Routes / Database Audit (read-only)

Generated from a verified read-only inspection of the existing `restaurant-pos` codebase.
No application source was changed by the audit. Paths are relative to `restaurant-pos/`.

## 1. Route tree

- All localized pages live under `apps/web/src/app/[locale]/`.
- Only `[locale]/(app)` is wrapped by the application shell (`apps/web/src/app/[locale]/(app)/layout.tsx:19-116`, `<AppLayout>` at line 115) after auth and RBAC checks.
- `/[locale]/login` and `/[locale]/dashboard` are **outside** the `(app)` group; `dashboard/page.tsx:10` is a redirect alias to `/[locale]` and has no sidebar/topbar.
- `/[locale]/theme-builder/page.tsx:10` is a redirect alias to `/theme-designer`.
- `enterprise/[key]/page.tsx:1-54` resolves generic resource/report/system surfaces from `WORKSPACE_KEYS`; unknown keys call `notFound()`.
- `/enterprise/theme-profiles` exists only in the backend registry (`backend/src/nest/enterprise/enterprise.registry.ts:5754-5799`) and is excluded from the public catalog (`packages/shared/src/enterpriseCatalog.ts:390-399`), so the web page 404s although the API is reachable.
- Route groups, not duplicate folders, are the only organizational mechanism. No duplicate physical route definitions were found; the two redirects are compatibility aliases.

## 2. Navigation configuration

Source chain:

1. `packages/shared/src/enterpriseCatalog.ts` — canonical 164-item catalog, 13 sections, 164 keys, route/hash/permission metadata, `define()` generator (lines 142-181).
2. `apps/web/src/config/navigation.ts` — derived `NavKey`, `NavSectionId`, `NavEntry`, `SECTION_IDS`, `NAV_ICONS`, `navTarget`, `isNavItemActive`, `findActiveNavEntry`, `findNavEntryForPath`, `navigationSections`, `mobilePrimaryNavIds` (lines 124-557).
3. Consumers: `AppLayout.tsx`, `(app)/layout.tsx` route guard, `(app)/page.tsx` dashboard cards, `NavSearchDialog.tsx`, `hooks/useHash.ts`, tests.
4. Backend mirror: `backend/src/nest/enterprise/enterprise.registry.ts` — literal duplicate, parity-tested by `tests/enterprise-coverage.test.mjs:330-343`.

Verified facts:

- All items are **flat** children of one section. There is no recursive nested children structure; "child" navigation is expressed as URL hashes such as `/orders#PENDING`, `/inventory#batches`, `/automation#approvals`.
- Labels come from `nav.<key>` translations; icons from `NAV_ICONS[item.key] ?? Circle`.
- The only action item is `alertsNotifications` → `NotificationCenterDialog` (`AppLayout.tsx:306-318,762-766`).
- Permissions are from `packages/shared/src/permissions.ts`; the only non-vocabulary value is `"superadmin"`, handled in `hooks/usePermissions.ts:24-31`. Client filtering is advisory; backend `@Permissions` guards are authoritative.
- Duplicate catalogue targets: `organizationSettings`/`businessSettings` → `/business-settings`; `batchManagement`/`expiryTracking` → `/inventory#batches`; `backgroundJobs`/`executionHistory` → `/automation#execution-history`; `emailSms`/`whatsapp` → `/integrations#messaging`; `approvalWorkflows`/`approvalCenter` → `/automation#approvals`. At most one of each pair can be active.

## 3. Sidebar implementation (`apps/web/src/components/layout/AppLayout.tsx`)

- `visibleSections` (156-210): maps theme-builder nav preferences, applies `can(permission)`, sorts by builder order, drops empty sections, appends custom sections (`custom-section-<id>`).
- `navItems` (212) is the flattened item list; active detection via `findActiveNavEntry`, `activeSection`, `isNavItemActive` (214-230). Visits recorded to local `recent` (223-225).
- Breadcrumb data built at 232-240; topbar breadcrumb rendered at 569-604.
- `renderNavItem` (292-347): icon, label hidden when collapsed, active dot, sr-only fallback; action items render buttons; links render `<Link>` with `data-nav-entry`/`aria-current`; collapsed items get `<Tooltip side="right">`.
- Sidebar `<aside>` at 371-529; logo header 379-416 (`BrandMark` collapsed, `BrandLogo` expanded, duplicate brand in topbar 550-567); branch chip 418-440; group headers/expand toggles 442-485; user card/logout 487-528.
- Group headers default **open** (`groupOpen = expanded[section.id] !== false`, line 448); one level of items only (no nested recursion).
- Mobile bottom navigation rendered only when `mobileMode === "bottom"` (712-748).
- Dialogs: `NavSearchDialog`, `NotificationCenterDialog`, quick-action dialog (751-798).

## 4. Breadcrumbs

- Shell breadcrumb: `AppLayout.tsx:232-240,569-604`; sources are `ENTERPRISE_SECTIONS` + the matched nav entry. Two levels, no real route-tree derivation.
- Enterprise workspace breadcrumb: `EnterprisePageShell.tsx:45-62`; duplicate section label, no links.
- Admin breadcrumb: `admin/layout.tsx:39-51`; hardcoded legacy keys `nav.mobile`, `nav.backend`, `nav.admin`.
- Preview-only `packages/ui/src/breadcrumbs.tsx` uses static demo data (`ThemeDesignerStudio.tsx:547-557`).
- Mismatches: `/enterprise/<key>` renders two overlapping breadcrumbs; routes without a nav entry fall back to `nav.dashboard`; hash deep links are not represented; admin labels use a separate vocabulary.

## 5. Database and existing APIs

Authoritative schema: `backend/prisma/schema.prisma` (backend package scripts wire this tree).
Two divergent older copies (`database/schema.prisma`, `database/schema.postgres.prisma`) and a stale single migration under `database/migrations` are **not** used by the runtime scripts.

Relevant models:

| Model | Location | Notes |
| --- | --- | --- |
| `Setting` | `backend/prisma/schema.prisma:655-659` | `key @unique`, JSON-encoded `value`; the only generic global key/value table. |
| `EnterpriseRecord` | `backend/prisma/schema.prisma:933-953` | `key`, optional `branchId`, `payload Json`, soft delete via `deletedAt`; used for `themeProfiles`. No unique constraint on `key`. |
| `Role`, `Permission`, `RolePermission` | 10-33 | Existing RBAC. |

Existing endpoints:

- `GET /settings?key=` and `PUT /settings/:key` (`backend/src/nest/settings/settings.controller.ts:9-30`, service 10-36, DTO `backend/src/nest/common/write-schemas.ts:139-141`).
- Generic enterprise resource API `GET/POST/PATCH/DELETE /enterprise/resources/:key[/:id]` plus restore (`backend/src/nest/enterprise/enterprise.controller.ts:18-111`).
- Theme profile persistence: `apps/web/src/lib/theme/themeProfileApi.ts` writes `{schema, version, config, library}` to `/enterprise/resources/themeProfiles`; backend schema `backend/src/nest/enterprise/enterprise.schemas.ts:54-62` only accepts `{version?, global?, components?}` and strips unknown keys — **the saved config/library payload is silently discarded**.
- Seed (`backend/prisma/seed.ts:8-30`) uses a legacy permission vocabulary (`manage_menu`, …) compensated by `backend/src/nest/common/effective-permissions.ts:31-36`.

No dedicated theme table, no page/module/component config table, and no `pageId`/`moduleId`/`componentId` columns exist. The reusable storage primitives are `Setting` (global JSON) and `EnterpriseRecord` (namespaced JSON payload, optional branch, soft delete).

## 6. Identifiers already in use

- Section ids: `overview, serviceOperations, kitchenOperations, inventoryProcurement, financeAccounting, customerMarketing, workforce, multiBranch, reportsBi, auditGovernance, automationWorkflows, integrationsConnectivity, systemAdministration` → UI ids via `SECTION_IDS` (`navigation.ts:432-446`).
- Page/module keys: 164 camelCase catalog keys such as `posTerminal`, `orderManagement`, `inventoryDashboard`, `salesReports`, `themeAppearance` (`enterpriseCatalog.ts:183-373`). These are the correct existing identifiers for page-scoped configuration.
- Hash deep-link ids: `PENDING`, `PREPARING`, `queue`, `ingredients`, `stock`, `batches`, `summary`, `activity`, `builder`, `approvals`, `execution-history`, `messaging`, `webhooks`, `permissions`, etc. Read by `hooks/useHash.ts`.
- Component ids (theme): `button, input, select, textarea, checkbox, switch, radio, card, table, badge, avatar, pagination, progress, alert, toast, skeleton, spinner, modal, dropdown, tooltip, drawer, tabs, breadcrumbs` (`componentRegistry.ts:310-738`).
- Local storage keys: `pos_navigation_v1`, `pos_theme_builder_v1`, `pos_theme_builder_library_v1`, `pos_theme_profile_meta_v1`, `theme`.

## 7. Verified defects

1. **D1 — Mobile bottom nav permanently empty.** `navigation.ts:539` pins legacy ids `dashboard, pos, orders, kitchen`, but catalog ids are `executiveDashboard, posTerminal, orderManagement, kitchenDisplaySystem`; `AppLayout.tsx:242-248` finds none. The test `apps/web/tests/layout/navigation-config.test.ts:235-237` only asserts the constant.
2. **D2 — Dashboard module cards never render.** `(app)/page.tsx:155-184` looks up legacy ids (`pos`, `orders`, …) in a catalog-keyed map, so all cards are filtered out; the intended mapping is documented in `apps/web/tests/dashboard/moduleCards.test.ts`.
3. **D3 — Dead test hook.** `AppLayout.tsx:330` checks `item.id === "themeDesigner"`, but the real id is `themeAppearance`.
4. **D4 — Duplicate targets and orphan backend route** (see §2 and §1).
5. **D5 — Breadcrumb hierarchy is not route-derived; duplicate enterprise breadcrumbs.**
6. **D6 — Three divergent Prisma schemas / two migration trees; only the backend tree is wired.**
7. **D7 — Theme profile payload schema mismatch drops persisted config/library.**
8. **D8 — Legacy permission vocabulary in seed.**
9. **D9 — Navigation layout/favorites/pinned/recent are localStorage-only.**
10. **D10 — Separate legacy nav definitions in `frontend/src/components/layout/AppLayout.tsx:27-39` and `apps/mobile/src/lib/access.ts`.**
11. **D11 — No breadcrumb representation for nested enterprise resources or hash deep links.**

## 8. Platform constraints

- Desktop is an Electron wrapper that loads the built web app (`apps/desktop/src/main/web-loader.ts:83-146`); it inherits web navigation verbatim.
- Mobile has its own route/permission map (`apps/mobile/src/lib/access.ts:12-69`) and does not consume the web nav registry; only `@restaurant-pos/shared` permissions/locales/sync constants are shared.

## 9. Files to own for fixes

Navigation/routes: `packages/shared/src/enterpriseCatalog.ts`, `apps/web/src/config/navigation.ts`, `apps/web/src/components/layout/AppLayout.tsx`, `apps/web/src/store/navigationStore.ts`, `apps/web/src/components/layout/NavSearchDialog.tsx`, `apps/web/src/hooks/useHash.ts`, `apps/web/src/app/[locale]/(app)/layout.tsx`, `apps/web/src/app/[locale]/(app)/page.tsx`, `admin/layout.tsx`, `enterprise/[key]/page.tsx`, `components/enterprise/EnterprisePageShell.tsx`, `components/settings/NavigationLayoutControls.tsx`.

Persistence/theme: `apps/web/src/store/themeBuilderStore.ts`, `apps/web/src/lib/theme/themeProfileApi.ts`, `apps/web/src/lib/theme/componentRegistry.ts`, `apps/web/src/app/[locale]/layout.tsx`, `backend/src/nest/settings/*`, `backend/src/nest/enterprise/*`, `backend/prisma/schema.prisma`, `backend/prisma/seed.ts`.

Tests encoding the broken contract: `apps/web/tests/layout/navigation-config.test.ts`, `apps/web/tests/dashboard/moduleCards.test.ts`, `tests/enterprise-coverage.test.mjs`, `tests/data-integrity-audit.mjs`, `tests/enterprise-responsive.mjs`.
