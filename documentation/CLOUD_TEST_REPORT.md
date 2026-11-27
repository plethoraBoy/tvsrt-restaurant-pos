# Cloud engagement — actual test results (2026-11-25)

No result below is assumed or fabricated. Commands were run from `restaurant-pos/` unless noted.

## Passed

| Check | Command | Result |
|---|---|---|
| Backend typecheck | `corepack yarn workspace @restaurant-pos/backend typecheck` | Clean, 0 errors |
| Web typecheck | `corepack yarn workspace @restaurant-pos/web typecheck` | Clean, 0 errors |
| Mobile typecheck | `corepack yarn workspace @restaurant-pos/mobile typecheck` | Clean, 0 errors |
| Mobile unit tests | `corepack yarn workspace @restaurant-pos/mobile test` | **18 files / 65 tests passed** |
| Desktop unit tests | `corepack yarn workspace @restaurant-pos/desktop test` | **11 files / 36 tests passed** |
| Lint (all workspaces) | `corepack yarn lint` | 0 errors; 1 pre-existing warning (`AppLayout.tsx:369` unused `branchLabel`) |
| Backend production build | `corepack yarn build:backend` | Passed (TypeScript compile + asset copy) |
| Web unit tests | `corepack yarn workspace @restaurant-pos/web test` | **70 files / 357 tests passed**, 2 failed (below) |
| Backup crypto self-test | `node scripts/backup-postgres-r2.mjs --self-test` | Passed — AES-256-GCM round-trip and SHA-256 OK |
| Script syntax | `node --check` on all 4 new backup/restore modules | Passed |
| Desktop build (earlier in this engagement) | `corepack yarn build:desktop` | Next.js standalone + Electron main/preload + NSIS x64/arm64/combined installers built successfully |
| Desktop installer launch (earlier) | `Skyview-POS-Setup-1.0.0-x64.exe` | Launched successfully (UI handed to user) |

## Failed / blocked (honest record)

### Web tests — 2 pre-existing failures (357/359 pass)

1. `tests/layout/appLayout.test.tsx` — expects active nav class `bg-white/[0.16]`; implementation emits `bg-white/[0.14]`. This is a stale assertion against the current theme style, not a functional failure. Not changed in this engagement; flagged as a test-maintenance item.
2. `tests/pos/terminal.test.tsx` — after cancelling the held-draft delete confirmation, a dialog is still present in the DOM (the Held orders sheet remains mounted). Behavioural/test-scope mismatch, unrelated to the cloud changes. Flagged for follow-up.

Neither failure touches the files changed in this engagement (error boundaries, monitoring module).

### Backend test suite — blocked locally by the known migration-provider defect

`corepack yarn workspace @restaurant-pos/backend test` fails before running any test:

```
Error: P3019 The datasource provider `postgresql` specified in your schema does not
match the one specified in the migration_lock.toml, `sqlite`.
```

This is finding DB-1 in the audit report, not a regression from this work. The repository's test harness forced SQLite while the authoritative schema is PostgreSQL.

**Repository-side fix applied:** `backend/tests/setup/test-db.ts` and `backend/vitest.config.ts` now use a dedicated PostgreSQL `skyview_test` database created with `prisma db push`; `.github/workflows/ci.yml` now provisions a `postgres:16-alpine` service and injects `TEST_DATABASE_URL`. The script explicitly refuses a production-looking target.

**Not verified locally:** no PostgreSQL server is running and the Docker daemon is unavailable in this environment, so the PostgreSQL test path could not be executed here. It must run in CI (where the service container exists) before being considered verified.

### External systems — not executed

No credentials, CLIs or accounts were available for Vercel, Render, Supabase project operations, Cloudflare R2, Sentry, or Better Stack. Therefore:

- No deployment was performed or claimed.
- No R2 upload, restore drill, or checksum verification against live storage was performed.
- No Sentry event or uptime alert was generated.
- The SigV4 R2 client was written from the AWS specification but has **not** been exercised against a live R2 endpoint.

## What to run next (in order)

```bash
# 1. In CI (postgres service available) — full suite including backend
yarn test

# 2. After configuring GitHub secrets — manual backup, then verify-only restore
#    (GitHub Actions → Backup workflow → workflow_dispatch, kind=manual)
node scripts/restore-postgres.mjs --key <objectKey> --verify-only

# 3. Full restore drill into an empty test database
node scripts/restore-postgres.mjs --key <objectKey> --target-url <TEST_DB_URL> --yes

# 4. Post-deploy smoke checks
curl https://<api>/health
curl https://<api>/health/ready
```

## Added 2026-11-26 — code-only, no live verification

New files and edits in this engagement (see `docs/PHASE_IMPLEMENTATION_STATUS.md`):

| Area | File(s) | Check performed |
|---|---|---|
| R2 provisioning | `scripts/setup-r2.mjs`, `.github/workflows/r2-setup.yml` | `node --check` passed. No Cloudflare API call made. |
| Restore drill | `.github/workflows/restore-test.yml`, `package.json` (`restore:test`) | YAML written; no GitHub Actions run. No restore performed. |
| Monitoring | `scripts/monitor-stack.mjs`, `scripts/lib/telemetry.mjs`, `.github/workflows/monitoring.yml` | `node --check` passed. No HTTP probes or Better Stack pings made. |
| Config/docs | `.env.cloud.example`, `BACKUP_AND_RESTORE.md`, `DISASTER_RECOVERY.md`, this report | Documentation only. |

### What was explicitly NOT done

- No Cloudflare bucket or API token was created; `setup-r2.mjs` has never been executed against `api.cloudflare.com`.
- No GitHub secret was read or written; no workflow was dispatched.
- No backup was downloaded, decrypted or restored; no `psql` validation ran against a restored database.
- No Vercel/Render endpoint was probed; no Better Stack heartbeat or log event was sent.
- No dependency was installed and no existing API contract was changed.

### Known blocker found (pre-existing, not changed here)

`scripts/restore-postgres.mjs` calls `mkdtempSync` at line ~132 but imports only `existsSync, mkdirSync, readFileSync, rmSync, writeFileSync` from `node:fs` at line 12. The restore drill will throw a `ReferenceError` at runtime until that file's owner adds the missing import. This file is outside this engagement's ownership, so it was deliberately left untouched.

### Commands to run once credentials exist

```bash
# 1. Provision R2 locally (secret captured to a 0600 file, never to logs)
cd restaurant-pos
export CLOUDFLARE_API_TOKEN='...' CLOUDFLARE_ACCOUNT_ID='...'
yarn r2:setup --out /secure/local/r2-credentials.json
yarn r2:setup --verify-only

# 2. In GitHub Actions: dispatch the restore drill (isolated postgres service)
#    "Restore drill — isolated PostgreSQL" -> kind=monthly

# 3. Local syntax gates (already passed here)
node --check scripts/setup-r2.mjs
node --check scripts/monitor-stack.mjs
node --check scripts/lib/telemetry.mjs

# 4. Monitoring dry run once secrets are configured
yarn monitor:check
```
