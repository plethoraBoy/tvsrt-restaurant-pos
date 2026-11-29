# Roles CRUD repair — 2026-11-30

## Root cause

`DELETE /api/roles/1000` and the Edit-role save both reached a router that had
no `PUT /:id` or `DELETE /:id` handler. `roles::router()` only exposed
`GET /`, `POST /`, and `GET/PUT /:id/permissions`. Unmatched paths inside a
nested Axum router return 404; the browser saw 502 because the Render-hosted
proxy was briefly returning gateway errors for the same requests. A second
cause was the admin role guard: it matched seed IDs such as `role-super-admin`,
while the live database uses `role_superadmin_001` and `1000`, so even a valid
manager session could be rejected with 403.

## Fixes

- `rust-backend/src/modules/roles/mod.rs`: added `GET /:id`, `PUT /:id`,
  `DELETE /:id`; list/get now return `id`, `name`, `description` and nested
  `rolePerms` matching the frontend `RoleRecord`.
- Delete is safe: Super Admin cannot be deleted; roles with assigned users are
  rejected with a clear message; `RolePermission` rows are removed in the same
  transaction; success returns 204.
- `rust-backend/src/middleware/auth.rs`: the guard now checks both the role ID
  and the role name from the JWT, so live role IDs are recognized.
- Audit entries are written for role create/update/delete and permission changes.

## Database verification (read/write on a temporary test role)

Created `role-crud-test-temp`, updated its name/description, deleted it, and
confirmed zero rows remained. No production role was modified or deleted.
Role `1000` has one assigned user (`10001`), so deleting it is correctly
rejected; the user must be reassigned first.

## Build/tests

`cargo check --all-targets`, `cargo test --all-targets` (15 tests),
`cargo clippy --all-targets -- -D warnings`, `cargo build --release` — all PASS.
