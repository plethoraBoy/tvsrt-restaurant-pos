# Page-level access control

Page grants extend the existing `Role` / `Permission` / `RolePermission` model. They never
replace it: the global `PermissionsGuard`, `@Permissions()` decorators and the enterprise
descriptor checks remain the single enforcement boundary.

## Resolution order

`resolveEffectivePermissions(prisma, roleId, roleName, userId, branchId)` merges, in
increasing precedence:

1. **role** — static `ROLE_PERMISSIONS` matrix plus DB `RolePermission` rows (group / administrator role)
2. **branch** — reused as the department/team scope
3. **user** — direct user override

An explicit `DENY` at any layer wins over an `ALLOW` at every layer, including the
superadmin wildcard. The wildcard is expanded to concrete keys before denies are applied so
a deny cannot be short-circuited by `*`. Legacy `manage` aliases are expanded before denies
and removed again when their source key is denied.

The guard re-reads grants from the database on every request, so a saved change applies
immediately — no token change or redeploy. The web app invalidates `auth.me` after a save
and refetches it on window focus so the UI reflects the new effective permissions.

## Subject mapping

| UI label | Stored `subjectType` | Existing model |
| --- | --- | --- |
| User | `USER` | `User.id` |
| Group / role | `ROLE` | `Role.id` |
| Team / department | `BRANCH` | `Branch.id` |

No duplicate organisation model was introduced.

## Actions

The eight columns map to existing keys where possible (`view→*.view`, `create→*.create`,
`edit→*.update`, `delete→*.delete`/`orders.cancel`/`*.manage`, `approve→approvals.manage`,
`export→*.export`), with new shared keys `access.view`, `access.assign`, `access.revoke`
and `access.export` for the management surface. See `packages/shared/src/pageAccess.ts`.

## Safety

- Superadmin roles and superadmin users cannot be given a deny on `roles.*`, `permissions.*`,
  `audit.*` or `access.*` management keys; the API returns 403.
- The seeded Super Admin role keeps its wildcard and cannot be renamed or changed by
  `RolesService`; at least one administrator always retains full access.
- Removal and reset require a `ConfirmationDialog` in the UI and `roles.delete` on the API.
- Every create/update/remove/reset/copy is written to `AuditLog` with `entity =
  "PageAccessGrant"` and `before` / `after` effect values. The history dialog reads
  `GET /api/audit?entity=PageAccessGrant`, so no second history table exists.

## Migration and seed

Development (local PostgreSQL from `docker-compose.yml`):

```bash
cd restaurant-pos
cp .env.example .env
docker compose up -d db
corepack yarn workspace @restaurant-pos/backend prisma:generate
corepack yarn workspace @restaurant-pos/backend exec prisma db push
corepack yarn prisma:seed
corepack yarn dev
```

Production / CI: `render.yaml` runs `prisma migrate deploy` in the shared backend build command
using `DIRECT_URL`. Run the same command in your own pipeline before starting the API, then start
the service normally.

The new migration `20261126000000_page_access_grants/migration.sql` is PostgreSQL, matching
the authoritative `schema.prisma` and the test database. `migration_lock.toml` was corrected
from the stale `sqlite` value. Older migrations in the folder were authored in SQLite
dialect, so validate `migrate deploy` against a staging database before production; dev and
the test harness use `prisma db push`, which applies the schema directly.

Seeding upserts the four new `access.*` permission rows. Existing users and roles keep
their grants unchanged and therefore keep their current access.

## Testing

```bash
# Pure resolution rules (no database required)
corepack yarn workspace @restaurant-pos/backend exec vitest run tests/page-access-resolution.test.ts

# Schema governance (no database required)
corepack yarn workspace @restaurant-pos/backend exec vitest run tests/prisma-schema.test.ts

# Full backend suite (needs a local PostgreSQL with a dedicated skyview_test database)
corepack yarn workspace @restaurant-pos/backend test

# Frontend vocabulary and surface checks
corepack yarn workspace @restaurant-pos/web exec vitest run --config tests/vitest.config.ts tests/admin/pageAccess.test.ts
```

`backend/tests/page-access.test.ts` contains the HTTP integration cases: a user-level deny
produces 403 on `GET /api/orders`, removal restores 200, non-admins get 403 on all
`/api/page-access` routes, invalid keys produce 400, superadmin protection returns 403,
and audit rows are written. It requires the PostgreSQL test database.
