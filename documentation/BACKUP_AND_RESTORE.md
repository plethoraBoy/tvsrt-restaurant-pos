# Backup and restore — Supabase PostgreSQL → Cloudflare R2

This is the authoritative backup procedure. It replaces the older local-only `yarn backup:db` as the disaster-recovery path. `yarn backup:db` remains useful for a quick local dump.

## 1. What is backed up

A PostgreSQL **custom-format** dump of the live Supabase database via `pg_dump`, including all 57 domain models (orders, payments, refunds, inventory, audit, users, settings, automation, enterprise), compressed with gzip, encrypted with AES-256-GCM, and hashed with SHA-256. No credential, connection string or customer PII is written into metadata.

## 2. R2 bucket layout

```
skyview-pos-backups/
├── database/
│   ├── daily/YYYY/MM/DD/skyview-pos-daily-YYYYMMDD.sql.gz.enc
│   ├── weekly/YYYY/MM/DD/skyview-pos-weekly-YYYY-Www.sql.gz.enc
│   ├── monthly/YYYY/MM/01/skyview-pos-monthly-YYYYMM.sql.gz.enc
│   └── manual/YYYY/MM/DD/skyview-pos-manual-<timestamp>.sql.gz.enc
├── files/
│   ├── receipts/        # reserved for future document storage
│   ├── invoices/
│   ├── product-images/
│   └── documents/
└── metadata/
    ├── checksums/<name>.json
    ├── backup-logs/<name>.log.json
    └── restore-reports/<name>.json
```

Retention: **daily 7**, **weekly 4**, **monthly 6**, **manual until deleted manually**. Retention removes only the oldest objects after the newest valid ones are kept; the latest backup is never deleted.

## 3. Required secrets

Set these in GitHub Actions (Settings → Secrets and variables → Actions), never in source:

| Secret | Purpose |
|---|---|
| `SUPABASE_DB_URL` | Session/direct connection (port 5432, no `pgbouncer=true`) |
| `R2_ACCOUNT_ID` | Cloudflare account id |
| `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` | Least-privilege R2 token (object read/write/list on `skyview-pos-backups` only) |
| `R2_BUCKET_NAME` | `skyview-pos-backups` |
| `BACKUP_ENCRYPTION_KEY` | `openssl rand -base64 32` — store the same value in your password manager |
| `BACKUP_NOTIFY_WEBHOOK` | Optional alert webhook for success/failure |

Provisioning and monitoring (both optional one-time / operational setups, not needed to run a backup):

| Secret / variable | Purpose |
|---|---|
| `CLOUDFLARE_API_TOKEN` | One-off bootstrap token (R2 Write + API Tokens Write), used only by `scripts/setup-r2.mjs`; revoke after provisioning |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account id used for provisioning |
| `BETTER_STACK_HEARTBEAT_URL` | Optional heartbeat pinged only when all monitor checks pass |
| `BETTER_STACK_INGEST_HOST` | Optional logs ingest host (default `https://in.logs.betterstack.com`) |
| `BETTER_STACK_SOURCE_TOKEN` | Optional logs source token, sent only as an `Authorization` header |
| Repository variables `FRONTEND_URL`, `BACKEND_URL`, `R2_BUCKET_NAME`, `BETTER_STACK_INGEST_HOST` | Non-secret overrides for the monitoring workflow |

R2 client uses only Node built-ins (SigV4 with `node:crypto` + `fetch`), so no dependency install is needed in CI.

## 4. Schedule

`.github/workflows/backup.yml` runs:

- Daily 02:15 UTC — `daily`
- Weekly Sunday 02:45 UTC — `weekly`
- Monthly 1st 03:15 UTC — `monthly`
- Manual `workflow_dispatch` with a `kind` selector

A workflow-level concurrency group prevents overlapping runs. A repeated daily/weekly/monthly run for the same period is a **no-op** (idempotent) unless `--force` is used.

## 5. Manual execution

From `restaurant-pos/`:

```bash
# Crypto round-trip smoke test (no DB/R2 access)
node scripts/backup-postgres-r2.mjs --self-test

# Real backup (requires secrets in the environment)
node scripts/backup-postgres-r2.mjs --kind daily
node scripts/backup-postgres-r2.mjs --kind manual --force
```

The script fails closed if `pg_dump` is missing, `DIRECT_URL` points at a pooler, the encrypted object's checksum differs after upload, or metadata cannot be written. Any failure produces a non-zero exit, a GitHub step summary, and a webhook alert.

## 6. Restore drill

See `documentation/DISASTER_RECOVERY.md`. Quick verification without touching any database:

```bash
node scripts/restore-postgres.mjs --kind daily --verify-only
```

Full restore into a **separate** database:

```bash
node scripts/restore-postgres.mjs --kind daily --target-url postgresql://user:pass@test-host:5432/skyview_restore --yes
```

The restore script refuses a target whose host/port/database matches `DIRECT_URL`, `SUPABASE_DB_URL` or `DATABASE_URL` unless `ALLOW_PRODUCTION_RESTORE=true` is explicitly set. That switch exists only for a separately approved production recovery, never for routine drills.

## 7. Guarantee limits

- Supabase Free does **not** guarantee automatic point-in-time recovery. Treat these R2 backups as the only recovery copy.
- Backups are encrypted at rest in R2 with a key that is **not** stored in R2 or GitHub. Losing `BACKUP_ENCRYPTION_KEY` means losing the backups.
- GitHub Actions artifacts are not backups; nothing relies on them.
- Verify the backup actually restores by doing a drill at least monthly and after every schema migration.

## 8. R2 provisioning (Phase 1)

`restaurant-pos/scripts/setup-r2.mjs` provisions the bucket and a single scoped credential. It uses only Node built-ins.

```bash
# From restaurant-pos/. Requires a one-off Cloudflare bootstrap token.
export CLOUDFLARE_API_TOKEN='...'      # Account: Workers R2 Storage Edit + User: API Tokens Edit
export CLOUDFLARE_ACCOUNT_ID='...'
export R2_BUCKET_NAME='skyview-pos-backups'   # default if unset

# Recommended locally: capture the one-time secret into a 0600 file, then set GitHub secrets.
yarn r2:setup --out /secure/local/r2-credentials.json

# Read-only preflight: bucket exists, is private, and existing S3 credentials work.
yarn r2:setup --verify-only
# Equivalent: node scripts/setup-r2.mjs --verify-only

# GitHub Actions: run the "Provision R2 backup bucket and scoped credentials" workflow with
# verify_only=true for the same read-only check.
```

What it does:

1. `GET /accounts/{account_id}/r2/buckets`; if missing, `POST /accounts/{account_id}/r2/buckets` with `storageClass: "Standard"` (R2 buckets are private unless public access is explicitly enabled; the script checks public-access configuration and fails if public access is on).
2. Resolves the `Workers R2 Storage Bucket Item Write` permission group via `GET /user/tokens/permission_groups` (documented fallback id `2efd5506f9c8494dacb1fa10a3e7d5b6`).
3. `POST /user/tokens` with a single `allow` policy scoped to `com.cloudflare.edge.r2.bucket.<ACCOUNT_ID>_default_<BUCKET>` only. No account-wide, zone, or other bucket permission is granted.
4. Derives `R2_ACCESS_KEY_ID = result.id` and `R2_SECRET_ACCESS_KEY = sha256(result.value)` (hex), as documented by Cloudflare.

**The token value and derived secret are never printed.** Only the bucket name, account id, token name, permission scope and Access Key ID go to stdout. Use `--out <path>` to persist the one-time secret locally (mode 0600), copy the four values into GitHub secrets, then delete the file. Without `--out` the secret is unrecoverable and a new token must be created.

**Honest status:** the script and workflow are written and syntax-checked, but have **not** been run against Cloudflare. No bucket, token or credential has been created or verified.

## 9. Automated restore drill (Phase 3)

`.github/workflows/restore-test.yml` runs monthly (`20 3 1 * *`) and on `workflow_dispatch`:

```bash
# GitHub Actions -> "Restore drill — isolated PostgreSQL" -> Run workflow
# kind: daily | weekly | monthly ; key: optional exact R2 object key
```

The job starts a fresh `postgres:16-alpine` service (`skyview_restore_test`), blanks `DIRECT_URL`/`SUPABASE_DB_URL`/`DATABASE_URL`, and calls the existing `scripts/restore-postgres.mjs` with `--kind` (or `--key`), `--target-url` pointing at the service container, and `--yes`. It then uses `psql` to assert that `Order`, `Payment`, `Refund`, `Inventory`, `KitchenTicket`, `AuditLog` and `User` exist and to select their row counts. The JSON report written and uploaded to R2 by the script is printed and also attached as a GitHub artifact. Failures post to `BACKUP_NOTIFY_WEBHOOK` when configured.

Local equivalent (never point `--target-url` at production):

```bash
yarn restore:test --kind monthly --verify-only
yarn restore:test --kind monthly --target-url postgresql://postgres:postgres@127.0.0.1:5432/skyview_restore_test --yes
```

**Honest status:** the workflow is written, but has **not** run in GitHub Actions. No live restore has been performed. Note: `scripts/restore-postgres.mjs` currently calls `mkdtempSync` without importing it from `node:fs`; that pre-existing defect will make the restore step fail at runtime until it is fixed by the owner of that file. It is intentionally left untouched here.

## 10. Free-tier limits to plan around

- **Cloudflare R2 free allowance** (subject to change): ~10 GB-month storage, 1M Class A (write/list) and 10M Class B (read) operations per month, no egress fees. Encrypted dumps are small, but retention still consumes storage; monitor usage.
- **Supabase Free**: projects pause after roughly a week of inactivity, and automatic point-in-time recovery is not guaranteed. A paused project breaks backups and `/health/ready`.
- **Render free/low tier**: instances sleep when idle; the first probe after idle can be slow. Give uptime checks generous timeouts.
- **GitHub Actions free minutes**: frequent backup, restore-drill and 30-minute monitoring runs consume included minutes on private repositories.
- **Better Stack free plan**: limited monitors/ingest volume and some alert channels may be plan-gated. Verify quota before relying on notifications.

**Honest status:** no live verification of R2, Supabase, Render, GitHub Actions or Better Stack has been done in this engagement. Everything above is code/config readiness only; see `docs/PHASE_IMPLEMENTATION_STATUS.md`.
