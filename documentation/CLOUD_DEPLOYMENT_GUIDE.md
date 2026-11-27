# Cloud deployment guide (free-tier first)

This guide describes the exact repository-side configuration and the manual steps that still require your accounts. **No deployment has been performed by the automation** because no provider credentials/CLIs were available.

## 0. Prerequisites you must provide

- GitHub repo connected to Vercel and Render (repo: `plethoraBoy/tsvrt-web`).
- Supabase project with PostgreSQL (session URL port 5432 and transaction pooler port 6543).
- Cloudflare account with R2 bucket `skyview-pos-backups` and a least-privilege API token.
- Optional: Sentry and Better Stack accounts.

Never paste these values into source control. Use `.env.cloud.example` as the checklist.

## 1. Database (Supabase)

1. Verify the live database is healthy and take a manual backup (`.github/workflows/backup.yml` → `workflow_dispatch`, kind `manual`) **before any schema work**.
2. Do **not** run `prisma migrate deploy` against Supabase with the committed migration chain: it is SQLite-flavoured (`migration_lock.toml = sqlite`) and will fail with P3019. Use the regeneration plan in `CLOUD_AUDIT_AND_ARCHITECTURE.md` §8 on a clean database first.
3. Keep `POSTGRES_URL` unset so runtime (Prisma) and backup (`DIRECT_URL`) resolve to the same database.
4. Application users are managed by the app's own JWT/RBAC; do not expose Supabase service-role keys anywhere in web/mobile/desktop.

## 2. Backend (Render)

Blueprint: `render.yaml` at the **repository root**.

| Setting | Value |
|---|---|
| Blueprint path | `render.yaml` (repo root) |
| Root directory | `restaurant-pos` |
| Build | `corepack yarn install --immutable && corepack yarn workspace @restaurant-pos/backend prisma:generate && corepack yarn build:backend` |
| Start | `corepack yarn workspace @restaurant-pos/backend start` |
| Health check | `/health` (liveness), `/health/ready` (DB readiness) |
| Services | `skyview-{all,core,catalog,orders,analytics}-api` |
| `API_SERVICE` | `all`, `core`, `catalog`, `orders`, `analytics` respectively |

Required dashboard secrets: `DATABASE_URL` (pooler), `DIRECT_URL` (session), `JWT_SECRET`, `JWT_REFRESH_SECRET`. The blueprint's shared env group generates JWT secrets; if you already have sessions, paste the existing secrets instead so tokens keep validating.

Notes:
- `SWAGGER_ENABLED` is now `false` in the blueprint. Enable only temporarily for debugging.
- `TRUST_PROXY=1` is the default in production so the rate limiter sees real client IPs.
- The blueprint currently declares a **paid** `0.5c-512mb` plan. For a free-tier trial, deploy only `skyview-all-api` on a free instance; all modules load under `API_SERVICE=all` and the web rewrites already support a single base URL. Do not change API contracts.
- Free instances sleep when idle. There is no artificial keep-alive. Document a cold-start window to staff; Better Stack should tolerate the first slow check.
- Graceful shutdown (SIGTERM → close HTTP/Socket.IO/Nest/Prisma) is implemented; no special Render setting needed.

## 3. Frontend (Vercel)

Config: `restaurant-pos/vercel.json`.

| Setting | Value |
|---|---|
| Framework | Next.js |
| Root directory | `restaurant-pos` |
| Build command | `yarn build:web` |
| Output directory | `apps/web/.next` |
| Install command | `yarn install --immutable` |

Environment variables: `BACKEND_ORIGIN` (Render API origin), `NEXT_PUBLIC_API_BASE_URL=/api`, `NEXT_PUBLIC_SOCKET_URL` (optional; same-origin socket is the default), `NEXT_PUBLIC_MOBILE_APK_URL`, optional `NEXT_PUBLIC_SENTRY_DSN`.

Verification after deploy:
1. Open `https://<domain>/en/login`, sign in with a real staff account.
2. Check Dashboard, POS, Orders, Kitchen, Menu, Inventory, Customers, Reports, Settings, Theme Designer.
3. Check `/ta` locale, 390/768/1440 layouts, and a browser refresh on a deep route (SPA refresh handling is provided by Next App Router + rewrites).
4. Confirm no backend secret appears in the browser bundle (search built JS for `JWT_SECRET`, `DATABASE_URL`, `password`).

Custom domain: set it in Vercel, then add the exact hostname to `CORS_ORIGIN` on **every** Render service. HTTPS is automatic on Vercel/Render.

## 4. R2 backups

1. Create private bucket `skyview-pos-backups` (no public access).
2. Create an API token scoped to **Object Read/Write/List** on that bucket only.
3. Add the GitHub secrets listed in `BACKUP_AND_RESTORE.md` §3.
4. Run a manual workflow_dispatch backup; check the step summary and `metadata/checksums/` in R2.
5. Run `--verify-only` restore, then a full restore into a separate database.

## 5. Monitoring

Error monitoring uses dependency-free Sentry-compatible envelope reporting (works with any Sentry-compatible endpoint):

- Backend 5xx → `backend/src/lib/monitoring.ts` via `AllExceptionsFilter`. All events include `requestId`, service, route, method, status and code. Request bodies/headers are never sent.
- Web route errors → `apps/web/src/lib/monitoring.ts` via both error boundaries.
- Mobile render errors → `apps/mobile/src/lib/monitoring.ts` via `AppErrorBoundary`.

Set `SENTRY_DSN` (backend), `NEXT_PUBLIC_SENTRY_DSN` (web), `EXPO_PUBLIC_SENTRY_DSN` (mobile). Leave empty to disable. The POS continues to work if Sentry is unavailable.

Better Stack (or equivalent): create uptime monitors for
- Vercel frontend `/en/login`
- Render `skyview-all-api` `/health` (liveness) and `/health/ready` (DB)
- each additional Render service `/health`
- GitHub Actions backup workflow completion (via `BACKUP_NOTIFY_WEBHOOK`)

Alerts required: API down, frontend down, DB down, backup failure, failed verification, excessive 5xx rate. Do not point monitors at artificial keep-alive endpoints.

## 6. Free-tier limits and safe fallbacks

See `CLOUD_AUDIT_AND_ARCHITECTURE.md` §7. Key points:

- Vercel Hobby has commercial-use restrictions — verify licensing for a paying restaurant business.
- Five paid Render instances exceed free tiers. Run only `skyview-all-api` on free if needed; accept cold starts.
- Supabase Free does not guarantee PITR; R2 backups are the recovery copy.
- R2 free allowance is adequate for encrypted dumps with enforced retention.
- Upstash Redis is optional; the app works without it and no cache is the permanent store for orders/payments/inventory.

## 7. Rollback

See `DISASTER_RECOVERY.md` §8. Never re-run SQLite migrations against PostgreSQL.
