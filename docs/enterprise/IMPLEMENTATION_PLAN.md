# SKYVIEW POS — enterprise end-to-end implementation plan

Date: 2026-11-23
Root: `restaurant-pos/`
Status: active. All work is uncommitted in the shared worktree.

## Coordination rules

1. Work with the existing source, database, APIs, components and business data. Do not replace the app with a new architecture or mock data.
2. Never modify another agent's owned files. If a fix belongs to another owner, record it in your result document and notify the parent; do not edit around it.
3. Before editing any file under `apps/web/src`, read `apps/web/AGENTS.md` and the relevant guide in `apps/web/node_modules/next/dist/docs/` (or the resolved `node_modules/next/dist/docs/` from that directory). Follow deprecation notices.
4. Preserve the canonical branding: `Sky View` restaurant, `Skyview POS` app, exact `brand/source/logo-white.svg`, and desktop `appId com.restaurantpos.desktop`.
5. Preserve all existing auth, RBAC, routes, business records, Tailwind/NativeWind setup, and desktop/mobile behavior.
6. Backend validation and authorization are authoritative; frontend validation is for usability only.
7. Theme persistence uses the existing `Setting` table and existing Settings/Enterprise APIs. localStorage is cache/offline only.
8. No destructive migrations, no deleted business records, no duplicate theme engine, no duplicate role system, no new tables unless explicitly approved by the parent after review.
9. Every agent must verify with real commands, record exact outputs, and never claim human visual approval.
10. Append results only to your own result document. Do not overwrite another agent's report.

## Active ownership map

| Workstream | Owner | Owned files / scope | Must not touch |
| --- | --- | --- | --- |
| Navigation, sidebar, routing, breadcrumbs | Agent 2 (`ses_df9399e01ffe5VtcHgnYy9TPbE`) | `apps/web/src/config/navigation.ts`, `apps/web/src/components/layout/AppLayout.tsx`, route-derived breadcrumbs, sidebar states, related nav tests, `docs/rework/AGENT2_RESULT.md` | Theme files, POS/inventory/auth files |
| Theme Designer | Agent 3 | `apps/web/src/components/settings/ThemeDesignerStudio.tsx`, `apps/web/src/app/[locale]/(app)/theme-designer/page.tsx`, `apps/web/src/lib/theme/componentRegistry.ts`, related tests | Builder/persistence/store internals already owned by Agent 5 except via documented store actions |
| Theme Builder / lifecycle | Agent 4 | `apps/web/src/components/settings/ThemeBuilder.tsx`, `ThemePresetLibrary.tsx`, related tests, `docs/rework/AGENT4_RESULT.md` | Designer files, store internals |
| Theme persistence | Agent 5 (complete) | `backend/src/nest/settings/*`, scoped theme DTOs in `backend/src/nest/common/write-schemas.ts`, `backend/src/nest/enterprise/enterprise.schemas.ts` (theme payload only), `apps/web/src/lib/api.ts` theme functions, `apps/web/src/lib/theme/themeProfileApi.ts`, `apps/web/src/store/themeBuilderStore.ts`, theme tests, `docs/rework/AGENT5_RESULT.md` | New tables, new APIs |
| Responsive layout repairs | Agent 6 (complete) | Owned page/CSS files listed in `docs/rework/AGENT6_RESULT.md` | Sidebar files, theme panels |
| Independent QA / builds | Agent 7 (launch after implementation agents finish) | Read-only until integration, then test reports only | Source files |
| Auth & security | Enterprise Agent E1 | `backend/src/nest/auth/**`, `backend/src/nest/users/**`, `backend/src/nest/roles/**`, `backend/src/middleware/auth.ts`, `backend/src/routes/auth.ts`, `backend/src/routes/users.ts`, `apps/web/src/app/[locale]/login/**`, new `apps/web/src/components/auth/**`, auth/login tests, `docs/enterprise/E1_AUTH_RESULT.md` | AppLayout, nav, POS/inventory/theme files |
| POS business logic | Enterprise Agent E2 | `backend/src/nest/orders/**`, `backend/src/nest/payments/**`, `backend/src/nest/pos-drafts/**`, `backend/src/routes/orders.ts`, `backend/src/routes/payments.ts`, `apps/web/src/components/pos/**`, POS tests, `docs/enterprise/E2_POS_RESULT.md` | Inventory service files (call existing APIs/services only), auth/nav/theme files |
| Inventory & purchase | Enterprise Agent E3 | `backend/src/nest/inventory/**`, `backend/src/routes/ingredients.ts`, `apps/web/src/components/inventory/**`, `apps/web/src/app/[locale]/(app)/inventory/page.tsx`, inventory tests, `docs/enterprise/E3_INVENTORY_RESULT.md` | Prisma schema/migrations (request via E4), POS/auth/nav/theme files |
| Backend & database | Enterprise Agent E4 | `backend/prisma/schema.prisma`, new `backend/prisma/migrations/**`, `backend/src/nest/common/**` except existing theme DTO block, `backend/src/middleware/errorHandler.ts`, `backend/src/app.ts`, `backend/src/nest/app.module.ts`, `backend/src/nest/audit/**`, `backend/src/nest/prisma/**`, shared validation/error infrastructure, `scripts/security-audit.mjs`, `tests/data-integrity-audit.mjs`, `docs/enterprise/E4_BACKEND_RESULT.md` | Controller/service files owned by E1–E3, theme settings/enterprise files, frontend UI |

## Required implementation checks

### E1 — Authentication & security

- Verify and fix login/logout, validation, account status, lockout/rate limiting, password reset, token expiry/refresh, session handling, RBAC enforcement, branch/org access, audit logging.
- Never expose whether the password or the account identifier was the failing factor.
- Keep the existing JWT architecture unless a safe, reversible cookie-based migration is explicitly approved; document any residual gap instead of silently rewriting auth.
- Add real tests for valid/invalid/empty credentials, disabled/locked users, protection after logout, unauthorized API access, and refresh-after-login.

### E2 — POS business logic

- Audit cart, product selection, quantity/unit validation, discounts, taxes, pricing, payments, split payment, order creation, receipts, refunds/cancellations, drafts, idempotency.
- Enforce server-side recalculation; never trust frontend totals.
- Ensure stock deduction happens through the existing inventory service/API inside the order transaction boundary; if atomicity is impossible with current code, report the exact defect and do not edit E3's files.
- Add real tests for add/update/remove cart, tax/discount calculation, cash/UPI/split payment, duplicate checkout, receipt, full/partial refund.

### E3 — Inventory & purchase

- Audit opening stock, receiving, transfers, adjustments, reservation, sales deduction, returns, damaged/expired stock, reconciliation, movement history, branch isolation.
- Prevent duplicate movements, negative stock unless configured, double-receiving, unauthorized manual changes.
- Ensure sales deduction and return-to-stock are atomic and expose a stable contract to E2.
- Add real tests for receiving, adjustment, transfer, return, insufficient stock, duplicate movement, concurrent-safe deduction.

### E4 — Backend & database

- Audit every schema relationship, constraint, index, timestamp, soft delete, branch/org isolation, transaction path, duplicate prevention, error response, and audit log.
- Prefer shared validation/error infrastructure over scattered ad-hoc checks.
- Do not create a new RBAC system; use existing `Role`, `Permission`, `RolePermission`, and effective-permission helpers.
- Any migration must be additive/reversible and preserve existing data; verify with `prisma migrate deploy` on a temporary seeded database.
- Add real tests for schema integrity, API validation, duplicate prevention, transaction consistency, and error sanitization.

## Shared contracts / interfaces

- Theme contract: `docs/rework/AGENT5_RESULT.md` §2–§4.
- Route/navigation contract: `docs/rework/ARCHITECTURE_AUDIT.md` §1–§4.
- Responsive defects: `docs/ui-alignment/DEFECT_REGISTER.md`, `docs/rework/AGENT6_RESULT.md`.
- Auth/RBAC: existing `Role`, `Permission`, `RolePermission`, `backend/src/nest/common/effective-permissions.ts`, `apps/web/src/hooks/usePermissions.ts`.
- POS/inventory boundary: E2 consumes existing inventory APIs/services; E3 owns their implementation. Neither edits the other's files.

## Integration gates (parent / Agent 7)

1. `corepack yarn lint`
2. `corepack yarn typecheck`
3. `corepack yarn test`
4. `corepack yarn build`
5. `POS_E2E_BASE_URL=http://127.0.0.1:4000 corepack yarn test:workflow`
6. `corepack yarn test:data:integrity`
7. `corepack yarn test:enterprise:coverage`
8. `corepack yarn test:enterprise:browser`
9. `node scripts/ui-alignment-audit.mjs` (after screenshots, without overwriting `qa/alignment/before/**`)
10. Database persistence verification for theme global/page/module/component scopes after refresh, logout/login, reset.

No agent may mark the application production-ready. Agent 7 and the parent produce the final consolidated acceptance report.
