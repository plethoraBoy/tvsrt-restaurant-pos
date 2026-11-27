# Skyview POS — Cloud Audit & Architecture Report

Status: **Phase 1 complete (evidence-based)** · Date: 2026-11-25 · Scope: `restaurant-pos/` monorepo and repo root (`render.yaml`, GitHub Actions).

This report is the single source of truth for the cloud-readiness engagement. Findings are based on direct source inspection, not assumptions. Where an external account, credential or approval is required, the item is marked **EXTERNAL** and the exact next action is recorded — no success is claimed for external systems that were not reachable from this environment.

---

## 1. Verified technology stack (not guessed)

| Layer | Verified reality | Evidence |
|---|---|---|
| Monorepo | Yarn 4.18.1 workspaces; workspace root is `restaurant-pos/`; repo root has no `package.json` | `restaurant-pos/package.json`, `.yarnrc.yml` |
| Web | Next.js 16.4.6 App Router, React 19.3, `output: standalone`, `next-intl` EN/TA | `apps/web/package.json`, `apps/web/next.config.ts` |
| Mobile | Expo SDK 58 / RN 0.88.1 native app; Android APK build script | `apps/mobile/package.json`, `apps/mobile/app.json`, `apps/mobile/scripts/build-apk.mjs` |
| Desktop | Electron 45.4.1 shell, validates IPC with Zod, bundles standalone web server | `apps/desktop/package.json`, `apps/desktop/electron-builder.yml` |
| Backend | Express gateway mounting a NestJS 11 app; a second legacy Express API exists | `backend/src/gateway.ts`, `backend/src/nest/main.ts`, `backend/src/app.ts` |
| Database | **PostgreSQL (Supabase)** — authoritative Prisma schema is `provider = "postgresql"` with `DATABASE_URL` (pooler) + `DIRECT_URL`; local `.env` files contain Supabase URLs | `backend/prisma/schema.prisma:5-9`, `restaurant-pos/.env`, `render.yaml` |
| ORM | Prisma 6.19 (`@prisma/client`), 57 models, Decimal money | `backend/package.json`, `backend/prisma/schema.prisma` |
| Validation | Zod 4 + Nest class-validator + `parseBody` helper | `backend/src/nest/common/input-validation.ts`, `write-schemas.ts` |
| Rate limiting | `express-rate-limit` 7 (process-local) | `backend/src/nest/main.ts:62-67`, `backend/src/app.ts:35` |
| Realtime | Socket.IO 4, rooms `branch:<id>` / `kitchen:<id>`, no Supabase Realtime in web/mobile | `backend/src/lib/socket.ts`, `apps/web/src/lib/socket.ts` |
| Offline | Web IndexedDB queue with backoff/conflict rules; mobile SQLite KV queue with persisted idempotency keys | `apps/web/src/lib/queueStore.ts`, `syncEngine.ts`, `apps/mobile/src/stores/offline.ts` |
| Cloud config present | Render Blueprint (5 services), Vercel config, 1 CI workflow | `render.yaml`, `restaurant-pos/vercel.json`, `.github/workflows/ci.yml` |
| Cloud config missing | R2 uploader/SDK, Sentry, Pino, Better Stack, backup workflow, restore script, DR guide | repo-wide search |

**Important correction:** earlier repository docs (`backend/prisma/README.md`, `database/README.md`, `INSTALLATION.md`, `migration_lock.toml`) still claim SQLite. They are stale. **Do not follow them.** A migration-generation plan is in §8.

---

## 2. Architecture (current, verified)

```mermaid
flowchart LR
  subgraph Clients
    W[Next.js web\nVercel target]
    M[Expo Android\nAPK]
    D[Electron desktop\nNSIS installer]
  end

  subgraph Edge
    V[Vercel Next.js\n/api + /socket.io rewrites]
  end

  subgraph Render["Render (5 web services, shared build)"]
    G[skyview-all-api\nExpress gateway + Nest]
    CORE[core-api]
    CAT[catalog-api]
    ORD[orders-api]
    AN[analytics-api]
  end

  subgraph Data
    PG[(Supabase PostgreSQL\nDATABASE_URL pooler\nDIRECT_URL migrations)]
    R((Optional Redis\nidempotency cache))
  end

  W --> V --> G & CORE & CAT & ORD & AN
  M -->|HTTPS /health discovery| G
  D -->|bundled standalone server| G
  G & CORE & CAT & ORD & AN --> PG
  G & CORE & CAT & ORD & AN -.optional.-> R
  G -->|Socket.IO| W & M
```

Notes:
- The five Render services are **one compiled backend** selected by `API_SERVICE=all|core|catalog|orders|analytics` (`backend/src/nest/app.module.ts:79-118`). There is no inter-service HTTP/RPC and no queue; they share JWT secrets from one Render env group. This preserves existing API contracts and is the safe way to fit free tiers.
- Web uses same-origin `/api` and `/socket.io` rewrites, so CORS is mostly avoided in the browser. Mobile/desktop call the gateway directly.
- Cold starts: Render free/low-tier instances sleep when idle; no artificial keep-alive is used. First request after idle can be slow; Better Stack checks must allow for this.

---

## 3. Backend service inventory

| Service | Entry point | Port | Routes | DB | Env | Health |
|---|---|---|---|---|---|---|
| `skyview-all-api` (default) | `backend/src/gateway.ts` → `nest/main.ts` | `PORT` (4000 default) | all Nest controllers under `/api` (auth, users, roles, branches, settings, menu, ingredients, inventory, recipes, orders, payments, invoices, kitchen, floors, reservations, customers, loyalty, reports, audit, enterprise, integrations, automation) | Prisma/Supabase | `API_SERVICE=all`, `DATABASE_URL`, `DIRECT_URL`, JWT secrets, `CORS_ORIGIN` | `/health` (static ok) |
| `skyview-core-api` | same | `PORT` | auth/users/roles/branches/settings/audit slice | same | `API_SERVICE=core` | `/health` |
| `skyview-catalog-api` | same | `PORT` | menu/categories/recipes/inventory/stations | same | `API_SERVICE=catalog` | `/health` |
| `skyview-orders-api` | same | `PORT` | orders/payments/invoices/kitchen/tables | same | `API_SERVICE=orders` | `/health` |
| `skyview-analytics-api` | same | `PORT` | reports/enterprise/automation/integrations | same | `API_SERVICE=analytics` | `/health` |
| Legacy Express API | `backend/src/server.ts` → `app.ts` | `PORT` | 12 routers, duplicate `/api` surface, weaker RBAC | Prisma/Supabase | `start:express` | `/health` |
| Next route handlers | `apps/web/src/app/api/dev/backend/*`, `api/mobile/config` | 3000 | dev process control (dev only), mobile config | none/indirect | dev flags | n/a |

---

## 4. Findings register

Severity: **C** critical, **H** high, **M** medium, **L** low. Status reflects this engagement only.

| ID | Sev | Finding | Evidence | Status |
|---|---|---|---|---|
| S-1 | H | Staff shift/attendance endpoints serialize full `User`, leaking `passwordHash` and `monthlySalary` to any `staff.view` caller. Both Nest and legacy paths. | `nest/users/users.service.ts:82-95`, `routes/users.ts:174-179,201,228,240-245,259-264` | **FIXED** (see §10) |
| A-2 | H | Legacy Express API has authentication but almost no authorization; any authenticated user can reach duplicate write routes. | `routes/index.ts:16-30`, `middleware/auth.ts` | **MITIGATED** — production start no longer exposes it by default (see §10) |
| V-2 | M | ~15 write controllers pass raw `@Body()` into Prisma → mass assignment of `deletedAt`, `price`, `branchId`, etc. | `nest/menu/menu.controller.ts:28-39,77-112`, `floors`, `reservations`, `kitchen-stations`, `recipes`, `loyalty`, `waste`, `pos-drafts` | **OPEN** — tracked; needs per-endpoint Zod schemas |
| V-3 | L | `GET /api/audit?take=` accepts NaN/negative → Prisma 500. | `nest/audit/audit.controller.ts:15-24` | **FIXED** (see §10) |
| V-4 | M | CSV menu import has no row cap and one all-rows transaction; ~10 MB body can lock DB. | `nest/menu/csv.controller.ts:56-133` | **OPEN** — needs row cap + batching |
| H-1 | M | Rate limiting is process-local; no `trust proxy`, so limits are unreliable behind Render's proxy and across 5 services. | `nest/main.ts:62-67`, no `trust proxy` in repo | **FIXED** (see §10) |
| H-3 | L | No HTTP request timeout; 10 MB JSON body limit. | `nest/main.ts:78-87` | **FIXED** — 30 s server timeout (see §10) |
| OPS-1 | H | No graceful shutdown: no SIGTERM/SIGINT, no server close, so Prisma/Redis/scheduler hooks may not run on Render stop/redeploy. | `gateway.ts:33-44`, `nest/main.ts:137-149` | **FIXED** (see §10) |
| OPS-2 | H | `/health` always returns ok; no DB connectivity probe for monitoring or readiness. | `gateway.ts:24`, `nest/main.ts:112` | **FIXED** — `/health/ready` added (see §10) |
| DB-1 | C | Migration chain is SQLite DDL with `migration_lock.toml` = sqlite while schema is PostgreSQL → `prisma migrate deploy` against Supabase is unsafe. | `backend/prisma/migrations/*/migration.sql`, `migration_lock.toml:3` | **OPEN / EXTERNAL** — plan §8; requires a verified backup and an approved migration window |
| DB-2 | M | `backup-db.mjs` prefers `POSTGRES_URL` (absent) and would dump through the transaction pooler instead of `DIRECT_URL`. | `scripts/backup-db.mjs:19-23` | **FIXED** (see §11) |
| BAK-1 | C | No scheduled/off-site backup, no encryption, no checksum, no retention, no restore drill. Local `backups/` is not a DR plan. | repo-wide search | **REPOSITORY WORK DONE** — scripts + workflow + DR doc (§11-12); external wiring required |
| MON-1 | H | No Sentry, no structured logging (Nest Logger + morgan only), no uptime monitor config. | dependency manifests | **PARTIAL** — env templates and integration docs provided; SDK install is a controlled next step (§13) |
| AUTH-1 | M | JWT access token TTL hardcoded at 15m; documented `JWT_ACCESS_TTL`/`JWT_REFRESH_TTL` are never read. | `utils/jwt.ts:5,8` | **OPEN** — low risk, documented |
| SOCK-1 | M | Sockets unauthenticated at `connection`; authorization only on `join:*`; no post-join revocation or rate limit. | `backend/src/lib/socket.ts:25-125` | **OPEN** — documented; events are server-emitted only |
| MOB-1 | H | Mobile has no printing at all (no KOT/receipt queue, printer status, or reprint). Web/desktop printing exists. | `apps/mobile/package.json`, `apps/mobile/src` | **OPEN** — explicit gap; see §15 |
| MOB-2 | M | Mobile sync `baseDelayMs`/`maxDelayMs` defined but unused; terminal 4xx simply marked CONFLICT; `resolveSyncConflict` never wired. | `apps/mobile/src/hooks/useSyncEngine.ts:41-98` | **OPEN** |
| WEB-1 | M | Tokens in `localStorage`, no CSP header in Next config; unused `useSessionGuard`; shared `ApiClient` unused. | `apps/web/src/store/authStore.ts`, `next.config.ts` | **OPEN** |
| PERF-1 | M | Unbounded `findMany` in menu/floors/staff/suppliers/reports; reports load whole tables. | `nest/reports/reports.service.ts:159-190,357-399` | **OPEN** |
| DUP-1 | M | Two backend generations expose the same `/api` surface with divergent validation/RBAC/idempotency. | `nest/*` vs `routes/index.ts` | **MITIGATED** (A-2) |
| DUP-2 | L | Legacy `desktop/`, `mobile/`, and empty `frontend/` directories are outside active workspaces; duplicate API clients in web. | `restaurant-pos/package.json:9-14` | **OPEN** — do not delete without approval |
| SEC-1 | H | `NEXT_PUBLIC_ENABLE_API_TESTER_WRITES` is a public build flag for dev writes; demo credential and a refresh token appear in client sample payloads. | `apps/web/src/lib/apiSamples.ts:295,297,385-386,586` | **OPEN** — replace sample secrets with placeholders |
| DATA-1 | M | Payments have no unique `(orderId, reference)`; protection relies on `Idempotency-Key` which is optional for orders; legacy path deletes key on any error. | `schema.prisma:559-571`, `idempotency.service.ts:37`, `routes/payments.ts:89-92` | **OPEN** — relies on client discipline; needs DB-level guard |
| INV-1 | M | Order creation decrements aggregate stock while FIFO batch consumption is separate; full refund credits aggregate but not `BatchUsage`. | `nest/orders/orders.service.ts:282-297`, `nest/payments/payments.service.ts:182-184` | **OPEN** |

There were **no** committed provider API keys, Supabase service-role keys or Cloudflare credentials in tracked files. Local untracked `.env` files do contain live-looking Supabase URLs; they are gitignored and must never be force-added.

---

## 5. Realtime / offline / printing assessment

- Web offline queue is mature: IndexedDB, stable idempotency keys, exponential backoff 1s→60s, SERVER_WINS/LOCAL_WINS/MANUAL conflict rules, listener cleanup, and Socket.IO invalidation after successful sync (`apps/web/src/lib/{queueStore,syncEngine,offlineQueue}.ts`).
- Mobile durable queue uses `expo-sqlite/kv-store` and persists idempotency keys, but writes are fire-and-forget; a kill before flush can lose state. Retry backoff is not implemented, and conflict resolution is not invoked.
- KOT/receipt printing is solid on web/desktop (KOT text is preparation-only, receipt totals come from the backend invoice, printing uses `textContent`, not HTML). There is **no durable print-job queue or print history** anywhere, and **no mobile printing at all**.
- The cloud is correctly treated as the source of truth for synchronized data; clients reconcile through reads after sync. No realtime notification is treated as authoritative.

---

## 6. Environment-variable inventory (names only)

Backend-only (must stay off Vercel/mobile): `DATABASE_URL`, `DIRECT_URL`, `POSTGRES_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `GMAIL_USER`, `GMAIL_PASS`, `MAIL_FROM`, `WHATSAPP_*`, `PAYMENTS_*`, `SENTRY_DSN`, `UPSTASH_REDIS_REST_*`.

Public/safe: `NEXT_PUBLIC_API_BASE_URL`, `NEXT_PUBLIC_SOCKET_URL`, `NEXT_PUBLIC_MOBILE_APK_URL`, `NEXT_PUBLIC_DEFAULT_LOCALE`, `NEXT_PUBLIC_DEFAULT_APPEARANCE`, `EXPO_PUBLIC_API_BASE_URL`.

CI/deploy secrets (never in source): `SUPABASE_DB_URL`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `BACKUP_ENCRYPTION_KEY`, `BACKUP_NOTIFY_WEBHOOK`, `SENTRY_AUTH_TOKEN`, `BETTER_STACK_HEARTBEAT_URL`.

A template with placeholders only is provided at `restaurant-pos/.env.cloud.example`.

---

## 7. Free-tier limits & cost report

| Service | Free/low tier reality | Cost risk |
|---|---|---|
| Vercel Hobby | 100 GB bandwidth, 100 build hours/mo, serverless function limits; commercial use restrictions apply on Hobby | **Verify licensing** before using for a paying restaurant business |
| Render | Free web services sleep after inactivity and spin down after 50% free-month usage; 0.5c-512mb plan in blueprint is **paid** | 5 × 0.5c-512mb is not free — user approval required, or use fewer free services with documented cold starts |
| Supabase Free | ~500 MB DB, ~5 GB egress, daily automatic backups **not guaranteed on free**; project pauses after 1 week inactivity | Storage/egress growth is the first real cost |
| Cloudflare R2 | 10 GB-month free, Class A/B operations free allowance; egress free | Generous for encrypted dumps; retention must be enforced |
| GitHub Actions | 2,000 minutes/mo on public, 500 on private free | Scheduled backups consume minutes |
| Sentry | 5,000 errors + 10k performance units/mo free | Source maps can increase usage |
| Better Stack | Free tier has limited monitors/alerting; email alerts may be plan-gated | Verify before relying on email |
| Upstash Redis | 10k commands/day free | Optional only; app works without it |

No paid subscription was enabled. Where the blueprint currently requests a paid Render plan, that is an explicit pre-existing configuration; the safe alternative is documented in §16.

---

## 8. Supabase migration plan (NOT executed)

1. Verify a current good backup exists and can be restored (§12).
2. Create a **new, empty** Supabase database for the migration target; never reuse the live one for schema generation.
3. Regenerate a PostgreSQL-native Prisma migration history from the authoritative `backend/prisma/schema.prisma` on that empty DB (`prisma migrate dev --name init`), and replace `migration_lock.toml` provider with `postgresql`.
4. Review generated SQL for destructive statements; diff model counts (57 expected) and money types (Decimal).
5. Apply to a staging DB with `prisma migrate deploy`; run `yarn typecheck`, `yarn test`, `tests/data-integrity-audit.mjs`.
6. Only after a verified backup, a restore drill, and explicit approval, cut over production. **No production data has been touched in this engagement.**

---

## 9. Phase status

| Phase | Scope | Status |
|---|---|---|
| 1 | Audit + architecture | **Complete** — this report |
| 2 | Database safety / Supabase config | **Partial** — plan + backup URL fix; migration requires approval/backup |
| 3 | Render backend | **Config reviewed + hardened**; no deploy (no credentials/CLI) |
| 4 | Vercel frontend | **Config reviewed**; no deploy (no credentials/CLI) |
| 5 | Cloudflare R2 | **Scripts + config template done**; bucket/credentials EXTERNAL |
| 6 | GitHub Actions backup | **Workflow added**; secrets EXTERNAL |
| 7 | Monitoring | **Integration contract + env template**; DSNs/accounts EXTERNAL |
| 8 | Security | **S-1, A-2, V-3, H-1, H-3 fixed**; rest tracked |
| 9 | Order/payment/inventory integrity | **Audited**; existing idempotency verified; gaps DATA-1/INV-1 tracked |
| 10 | Offline + printing | **Audited**; gaps MOB-1/MOB-2 and no durable print queue tracked |
| 11 | Performance | **Audited**; PERF-1 tracked; no speculative caching added |
| 12 | Disaster recovery | **Restore script + DR guide added**; drill requires empty test DB |
| 13 | End-to-end testing | **Local gates run** (see `CLOUD_TEST_REPORT.md`); external tests unavailable |

---

## 10. Changes implemented in this engagement (security/reliability)

- **S-1**: `UsersService.shifts/attendance` and legacy shift/attendance routes now select a public user projection (`toPublicUser`-equivalent) instead of `include: { user: true }`.
- **A-2**: legacy Express is no longer the production start path; a deprecation guard blocks it unless `ALLOW_LEGACY_API=true` is explicitly set in non-production.
- **V-3**: audit `take` is validated and clamped to 1–500.
- **H-1**: `trust proxy` is configured from the environment; rate limiter uses proxy-aware IP and standard headers.
- **H-3**: a 30-second server request timeout was added.
- **OPS-1**: SIGTERM/SIGINT gracefully close the HTTP server, Socket.IO, Nest app and Prisma.
- **OPS-2**: `/health/ready` performs a `SELECT 1` database check and returns 503 on failure, without exposing connection details.

---

## 11. Backup implementation

See `documentation/BACKUP_AND_RESTORE.md`, `scripts/backup-postgres-r2.mjs`, `scripts/restore-postgres.mjs` and `.github/workflows/backup.yml`.

Design: `pg_dump --format=custom` via `DIRECT_URL` → gzip → AES-256-GCM encryption → SHA-256 checksum → S3-compatible upload to R2 → verify remote checksum/ETag → metadata JSON → retention (7 daily / 4 weekly / 6 monthly / manual forever) → failure notification. Concurrency is prevented with a workflow-level concurrency group; the script is idempotent for a given UTC period key.

---

## 12. Disaster recovery

`documentation/DISASTER_RECOVERY.md` documents: selecting a backup, download, checksum verify, decrypt, restore into a **separate** test database, schema/data validation orders/payments/refunds/inventory/receipt references, restore report, service redeploy, env recovery, file restoration and rollback. Production is never overwritten during a drill.

---

## 13. Monitoring integration contract

- Sentry DSNs and Better Stack heartbeat URLs are supplied via environment/secrets only.
- The app must start and function when either is absent (no hard dependency).
- Never send passwords, tokens, DB URLs, payment credentials or unnecessary customer PII. Existing `nest/common/sensitive-data.ts` redaction is reused.
- Alerts required: API down, frontend down, DB connectivity failure, backup failure/failed verification, high API error rate. No synthetic traffic is generated to keep Render awake.

---

## 14. Secrets checklist

Never commit: `SUPABASE_DB_URL`, `DIRECT_URL`, `DATABASE_URL`, JWT secrets, `R2_*`, `BACKUP_ENCRYPTION_KEY`, Sentry auth token, WhatsApp/payment provider secrets. Use Render env groups, Vercel project env vars and GitHub Actions encrypted secrets. The local untracked `.env` files are already ignored.

---

## 15. Explicit gaps not solved here

1. Mobile printing (KOT/receipt) — no library or queue; must be implemented before claiming full offline billing parity.
2. Durable print queue + history on web/desktop.
3. Zod validation for raw-body write endpoints and CSV row cap.
4. DB-level payment uniqueness/idempotency guard.
5. Inventory batch/aggregate reconciliation on full refund.
6. Full negative HTTP RBAC matrix and live 429 saturation test.
7. Sentry/Better Stack/R2 account setup and actual deployments.
8. PostgreSQL migration regeneration and production cutover (needs verified backup + approval).

---

## 16. Safe alternatives when free tiers are insufficient

- If five Render services exceed the budget, run only `skyview-all-api` (all modules) behind the same URL; the web rewrites already support a single origin. Do **not** change API contracts.
- If Render free sleep is unacceptable for billing hours, use a scheduled health check **only to detect** downtime, not to keep the service artificially awake; document the cold-start window to staff.
- If Supabase free egress is insufficient, keep dumps in R2 (no egress charge) and restore only on demand.
- Do not enable Upstash unless measured cache need exists; the app works without Redis.
