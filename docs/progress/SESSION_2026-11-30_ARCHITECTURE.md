# Persistent progress — architecture cleanup / CRUD repair, 2026-11-30

Scope: the three repositories under `F:\freelance projects\freelance projects\theskyview-git`.
This file is the resume point if the transformation spans sessions. Do not repeat
completed work; start from "Next task" below.

## Architecture baseline (verified from source, not docs)

- `tvsrt-backend`: Cargo workspace, 5 shared crates, 1 Axum gateway (:8000) and
  12 Axum services (:8001–:8012), SQLx 0.8 / PostgreSQL. No NestJS, Express,
  Prisma runtime, Redis or monolith source remains. `services/` and `crates/`
  are currently **untracked** in git (the old `platform/` tree is deleted in
  the working copy).
- `tvsrt-restaurant-pos`: Next.js 16 App Router web app (41 pages), Expo mobile,
  Electron desktop, Tauri shell (untracked WIP), 11 shared packages. There is
  no Node application backend; `apps/backend/` holds one mirrored CSV helper.
- `tsvrt-website`: marketing site only; the old Express/Nest backend exists
  only in git history.

## Completed in this session

1. **502 / role routing root cause fixed.** The gateway canonicalises browser
   `/api/<module>` paths to `/api/v1/<module>` before auth and proxying
   (`services/api-gateway/src/main.rs`). Previously `/api/roles/1000` was
   treated as a public legacy path and then rejected with 404; the browser saw
   502 from an unreachable rewrite target.
2. **Stale port configuration fixed.** `tvsrt-restaurant-pos/.env.example` split
   origins and `apps/web/.env.local` now use the gateway on :8000 instead of the
   dead :4000. `next.config.ts` no longer cites a NestJS module as the contract
   source.
3. **Roles CRUD parity repaired** (`services/identity/src/main.rs`): added
   `GET /api/v1/roles/:id`, `description` persistence, duplicate-name 409,
   built-in Super Admin protection, admin-only write authorization, transactional
   delete with assigned-user check and clear 409 message, and AuditLog entries.
4. **Staff CRUD repaired** in the same service: `POST /api/v1/users`, full
   `PUT /api/v1/users/:id` (name/email/username/password hash/role/branch/salary),
   admin-only writes, duplicate-email 409, and `role`/`monthlySalary` fields in
   `GET /users` to match the web DTOs.
5. **Money-field DTO repairs**: customers `DiscountInput` now accepts the web's
   `type` field (was silently defaulting every discount to PERCENT); billing
   `TaxInput` accepts `serviceCharge`; added `PUT /payments/tax-configs/:id`
   and `GET /payments/refunds`. Web discounts page now calls the owned
   `/discounts` contract instead of `/payments/discounts`.
6. **Documentation**, `README.md` (POS) and `tvsrt-backend/README.md` now describe
   the Rust-only architecture; `documentation/API.md` discounts/refunds rows fixed.
   Older docs that still describe Express/Nest are explicitly marked historical.

## Verified in this session

- `cargo check --workspace --all-targets`: PASS.
- `cargo test --workspace`: PASS (10 unit tests; new tests cover path
  canonicalisation, role authorization, protected roles, staff DTO mapping,
  discount `type` alias, tax `serviceCharge` alias).
- `cargo clippy --workspace --all-targets -- -D warnings`: PASS.
- `bun run typecheck:web`: PASS.
- `bun run --filter @restaurant-pos/web lint`: PASS (3 pre-existing unused-variable warnings).
- `bun run test:web`: PASS (92 files / 436 tests).
- `bun run build:web`: PASS (273 static pages; standalone server prepared).
- Live gateway probe on a spare port: `/health` 200, `/api/roles/1000` and
  `/api/v1/roles/1000` both 401 without a JWT and both reach the identity
  service with one (gateway log confirms canonical path). No 502/404 from the
  gateway path itself.

## Supabase verification (via MCP, after the first report)

- Connected to the live Supabase Postgres as `postgres`: 71 public tables,
  3 roles, 3 users, 59 permissions. Role `1000` ("Admin") has 1 assigned user
  (`10001`), so the repaired DELETE correctly returns 409 until reassignment.
- Verified the **exact SQL** used by the repaired handlers with temporary rows:
  role create/read/update/details/duplicate-check, role-permission mapping,
  user create/read/update/soft-delete, duplicate-email check, AuditLog insert,
  discount `type=FLAT` insert, tax `serviceCharge` create/update, refund list.
  All behaved as expected. **All temporary rows were deleted**; final counts
  returned to 3 roles / 3 users / 59 permissions, zero `qa_tmp_%` rows.
- Applied migration `20261130_role_user_lookup_indexes`: indexes on
  `User(roleId)` and `RolePermission(permissionId)` (both flagged by the
  Supabase performance advisor). Existing business data untouched.
- Supabase security advisor: 71 tables have RLS enabled with no policies. This
  is expected for the current design (all access is through the Rust backend
  using the `postgres` role); it means no browser/anon key access is possible.

## Still not verified / blocked

- No database connection string is exposed by the MCP server, so the Rust
  services could not be pointed at this Supabase project. HTTP-layer CRUD
  against the live DB therefore remains untested; only its SQL was verified.
- The deployed `skyview-all-api.onrender.com` still serves an older binary;
  a redeploy is required before production behaviour matches this source.
- No valid production credentials, so browser E2E with real orders/payments was
  not run. No production business rows were created, modified or deleted.
- Android build needs JDK/SDK; hardware (printer, scanner, drawer) untested.

## Page-by-page CRUD implementation pass (later in the session)

A full page-by-page audit is in `PAGE_CRUD_AUDIT_2026-11-30.md`. In that pass the
remaining missing handlers were implemented in Rust: recipes, menu secondary
editors, CSV export/import, ingredients/suppliers/PO/batches/receive, branch and
reservation writes, shifts and attendance, loyalty config and redemption,
password reset, refund idempotency, report exports and DTO shapes, theme config
layering, plan features, automation, integrations, and enterprise resources.
All 12 Axum services plus the gateway compile; `cargo test --workspace` (24 unit
tests), `cargo clippy -- -D warnings`, `bun run typecheck:web`, `bun run test:web`
(436 tests) and `bun run build:web` pass.

## Next task

1. Supply a Supabase session-pooler `DATABASE_URL` (or run the services in an
   environment that has it), restart the gateway/services with the new binaries,
   then repeat the CRUD cycle through `http://127.0.0.1:8000/api/v1/...` for the
   newly added endpoints (reservations, recipes, automation, integrations,
   theme config, report exports) and confirm rows in SQL. Delete only temporary records.
2. Close the remaining contract gaps already identified: shifts POST/PUT,
   attendance clock-in/out, recipes GET/POST/PUT, menu CSV import/export,
   ingredient batch usage and purchase-order receiving, report exports, and
   enterprise/automation writers. Each needs a Rust handler and a DTO test.
3. Consider covering indexes for the other 34 advisor findings before load.
