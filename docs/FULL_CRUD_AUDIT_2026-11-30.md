# Application-wide CRUD audit — 2026-11-30

## Method and limits

Static inventory of all 41 `page.tsx` routes in `apps/web/src/app`, all direct
`api.get/post/put/patch/delete` calls, and all Axum routers + generic CRUD
resources. Live Supabase was inspected with the Supabase MCP tool. SQL for each
repaired endpoint was replayed against the live database using temporary test
rows, which were deleted afterwards. No browser-authenticated E2E run was
possible (production credentials were not used), so "rendered UI shows the row"
is **not verified** here.

## Inventory summary

- 41 page routes; 37 raw `<button>` elements and 87 `onClick` handlers in page
  files, with the majority of controls coming from shared components.
- API calls are concentrated in hooks/components (e.g. `lib/tables/api.ts`,
  dashboard hooks, admin pages), not only in `page.tsx`.
- Backend coverage: ~50 explicit routes plus a generic CRUD fallback for ~57
  resource prefixes. Unmatched paths inside a nested Axum router return 404.

## Repaired in this pass

| Area | Before | Fix | Status |
|---|---|---|---|
| Roles CRUD | `PUT /roles/:id` and `DELETE /roles/:id` had no handlers; admin guard matched wrong role IDs | Full role CRUD added, list/get return `rolePerms`, guard checks live ID + role name, safe delete (super-admin and assigned roles protected) | **FIXED AND VERIFIED** (SQL + unit tests) |
| SaaS plans/tenants | `/plans/:id/features`, `/tenants/:id/subscription`, `/tenants/:id/devices` fell into generic CRUD and silently did nothing | New `modules/saas` with real handlers and correct JSON shapes | **FIXED AND VERIFIED** (SQL queries + temporary CRUD rows) |
| API explorer | `/health` catalog path caused 404; 502s blanked results | `/api/health` path, GET retry for 502/503/504 | **FIXED AND VERIFIED** (typecheck + tests) |
| Server control | Stale Node command | `cargo run` in the Rust crate | **FIXED BUT NOT VERIFIED** (local DB unreachable) |
| Dashboard payment channels | `paymentBreakdown` array treated as object → `reports.channels.0` | Normalize both shapes | **FIXED AND VERIFIED** (typecheck + tests) |

## Verified live database behaviour

- Role list JSON matches frontend `RoleRecord` (`id`, `name`, `description`,
  `rolePerms.permission`).
- Temporary role created → updated → deleted; zero rows remained.
- Role `1000` has one assigned user; deletion is correctly rejected until the
  user is reassigned.
- Plan/tenant list JSON matches frontend `Plan`/`Tenant` interfaces; temporary
  plan, feature, tenant, device and subscription created and cleaned up.

## Not fixed / blocked

- **NOT FIXED** — complete browser-driven verification of every button on all
  41 pages; no authenticated production session was used.
- **NOT FIXED** — password-reset request/confirm endpoints; delivering a real
  OTP requires an email provider that is not configured.
- **NOT FIXED** — image upload endpoints, webhook receivers, menu CSV import,
  `/api/errors`, page-access copy/reset.
- **BLOCKED BY EXTERNAL DEPENDENCY** — Android build/device tests (no JDK),
  Electron hardware tests, and local backend DB access (`PoolTimedOut`).
- **BLOCKED** — Render redeploy; all new handlers exist in the pushed source but
  the deployed API still serves the previous binary.

## Build gates

`cargo check --all-targets`, `cargo test --all-targets` (15 tests),
`cargo clippy --all-targets -- -D warnings`, `cargo build --release`,
`bun run typecheck:web`, `bun run test:web` (91 files / 433 tests) — all PASS.
