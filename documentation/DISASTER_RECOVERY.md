# Disaster recovery procedure

Goal: restore Skyview POS to a working state with verified business data, without ever overwriting production during a drill.

## RTO / RPO targets (realistic for the free/low-tier stack)

- **RPO**: up to 24 hours (daily backups). Reduce to minutes only with a paid continuous-recovery plan; not assumed here.
- **RTO**: 1–3 hours including provisioning a clean database, restore, validation and redeploy. Render cold starts add minutes.

## 1. Validate that a backup exists

1. Open R2 → `skyview-pos-backups` → `database/daily/` (or weekly/monthly).
2. Find the newest `*.sql.gz.enc` and its `metadata/checksums/<name>.json`.
3. Record the `periodKey`, `encryptedSha256` and `createdAt` from the metadata.

CLI equivalent:

```bash
node scripts/restore-postgres.mjs --kind daily --verify-only
```

This downloads the object, checks the SHA-256, decrypts with `BACKUP_ENCRYPTION_KEY`, gunzips, and reports the dump size. It does not touch any database.

## 2. Restore into a separate test database

Create a **new, empty** Supabase database (or local PostgreSQL) — never reuse the live one.

```bash
node scripts/restore-postgres.mjs \
  --kind daily \
  --target-url postgresql://USER:PASSWORD@TEST_HOST:5432/skyview_restore \
  --yes
```

The script:

1. Refuses a production target unless explicitly unlocked.
2. Verifies remote checksum against metadata.
3. Checks the key fingerprint so a wrong `BACKUP_ENCRYPTION_KEY` fails immediately.
4. Decrypts and runs `pg_restore --clean --if-exists --no-owner --no-privileges`.
5. Counts rows in `Order`, `Payment`, `Refund`, `Inventory`, `KitchenTicket`, `AuditLog`, `User`.
6. Writes `backups/restore-reports/restore-<timestamp>.json` and uploads a copy to R2.

## 3. Validate business data

Compare the restored counts against known-good expectations before considering a restore successful:

| Check | What to verify |
|---|---|
| Orders | Recent N orders present with correct `orderNumber`, status, totals and `branchId` |
| Payments | Each paid order has a matching `Payment`; paid totals equal order totals |
| Refunds | Refund rows reference valid payments/orders and do not exceed paid amounts |
| Inventory | Stock quantities and `IngredientBatch`/`BatchUsage` records are consistent with recent sales |
| Invoices / receipts | `Invoice.orderId` and `invoiceNumber` unique; PDF/receipt references still resolvable |
| Audit | `AuditLog` contains the order/payment/refund events for the restored period |
| Users | Staff accounts, roles and permissions intact; no `passwordHash` exposed by API reads |

Run the repository's read-only integrity audit against the restored database (point `DATABASE_URL` at the test DB first):

```bash
corepack yarn test:data:integrity
```

## 4. File/attachment recovery

The current backend stores image/document **URLs**, not uploaded blobs, so restoring the database restores those references. Reserved R2 folders (`files/receipts`, `files/invoices`, `files/product-images`, `files/documents`) are for future file storage; if a file storage feature is added later, restore those objects with the same checksum procedure before switching traffic back.

## 5. Database connection recovery

1. Confirm Supabase project is not paused (Free projects pause after ~1 week of inactivity).
2. Confirm `DIRECT_URL` (port 5432) and `DATABASE_URL` (port 6543, `?pgbouncer=true`) are both set in Render.
3. Check `GET /health/ready` on each Render service — 200 means DB reachable, 503 means not.
4. If pooler connections are exhausted, restart the affected Render service (graceful shutdown now closes Prisma cleanly).

## 6. Service redeploy

```bash
# All five services share one blueprint
render.yaml -> New Blueprint -> select repo root -> apply
```

Verify after deploy:

```bash
curl https://your-api.onrender.com/health
curl https://your-api.onrender.com/health/ready
```

Then smoke-test login, dashboard, one test order (not a real sale), and kitchen ticket visibility.

## 7. Environment variable recovery

Restore values from your secret manager using `.env.cloud.example` as the checklist. Never copy the local untracked `.env` file into another machine or commit it. Rotate `JWT_SECRET`/`JWT_REFRESH_SECRET` only with the understanding that all existing sessions will be invalidated.

## 8. Rollback

If a redeploy is bad:

1. Roll back the Render deploy to the previous successful commit (Render dashboard → Deploys → Rollback).
2. If the database schema was changed, do **not** blindly re-run SQLite-flavoured migrations. Use the PostgreSQL-native migration generated per `CLOUD_AUDIT_AND_ARCHITECTURE.md` §8, or restore the pre-migration backup into a new database and repoint `DATABASE_URL`/`DIRECT_URL`.
3. Re-run `/health/ready`, the data-integrity audit, and a billing smoke test.

## 9. Drill schedule

- Monthly: full restore into a test database + this checklist.
- After every schema migration: full restore drill before cutover.
- Quarterly: rotate `BACKUP_ENCRYPTION_KEY` by re-encrypting one retained backup into a new object and verifying it (never discard the old key until the new copy verifies).

## 10. Automated monthly drill (Phase 3)

`.github/workflows/restore-test.yml` performs steps 1–3 of this guide automatically:

- Trigger: `cron: '20 3 1 * *'` (monthly) or `workflow_dispatch` with `kind` (`daily`/`weekly`/`monthly`) and an optional exact `key`.
- Target: a **new** `postgres:16-alpine` service container with database `skyview_restore_test`. The job explicitly blanks `DIRECT_URL`, `SUPABASE_DB_URL` and `DATABASE_URL`; the restore script also refuses any target matching a production URL unless `ALLOW_PRODUCTION_RESTORE=true` is set (never set it for a drill).
- Installs `postgresql-client`, calls `node scripts/restore-postgres.mjs --kind <kind> [--key <key>] --target-url <service-db> --yes`.
- Validates with `psql`: `to_regclass('public."<table>"') IS NOT NULL` and `SELECT count(*)` for `Order`, `Payment`, `Refund`, `Inventory`, `KitchenTicket`, `AuditLog`, `User`. Zero rows are allowed; missing tables are not.
- Prints the script's JSON report and uploads it as the `restore-report` artifact; the script also uploads a copy to R2 under `metadata/restore-reports/`.
- Failures post to `BACKUP_NOTIFY_WEBHOOK` if set.

Required GitHub secrets: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `BACKUP_ENCRYPTION_KEY`; `BACKUP_NOTIFY_WEBHOOK` is optional. The workflow fails fast when any required secret is missing.

Manual equivalents from `restaurant-pos/`:

```bash
yarn restore:test --kind monthly --verify-only
yarn restore:test --kind monthly --target-url postgresql://postgres:postgres@127.0.0.1:5432/skyview_restore_test --yes
psql postgresql://postgres:postgres@127.0.0.1:5432/skyview_restore_test -tAc 'SELECT count(*) FROM "Order";'
```

**Not verified live:** this workflow has not been executed in GitHub Actions and no production backup has been restored into a test database. Before treating a drill as successful, run the manual data checks in section 3 against the restored database and confirm the counts against a known-good period.

## 11. Free-tier constraints during a real incident

- Supabase Free projects pause after ~1 week of inactivity; unpause before attempting a restore or expecting `/health/ready` to pass.
- R2 free storage/operation allowances are limited (~10 GB-month, 1M Class A / 10M Class B operations per month at the time of writing). Downloading a large backup repeatedly consumes Class B operations.
- Render free instances sleep; allow for cold starts when verifying a restored service.
- GitHub Actions minutes and Better Stack ingest volume are capped on free plans.

## 12. Current verification status

The backup, provisioning, restore-drill and monitoring code exists and passed local syntax checks. **No live Cloudflare, Supabase, Render, Vercel, GitHub Actions or Better Stack verification has been performed.** In particular, `scripts/restore-postgres.mjs` has a pre-existing missing `mkdtempSync` import that must be fixed by its owner before the automated drill can succeed. See `docs/PHASE_IMPLEMENTATION_STATUS.md` for the phase-by-phase status.
