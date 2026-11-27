# Deployment readiness

This document records the verified release gates for SKYVIEW POS. It is a planning and
verification artifact only: **this workstream does not deploy, modify live data, or push to
`origin/main` without explicit authorization.**

## Verified locally (2026-11-23, commit `463f721` before agent integrations)

| Gate | Result |
|---|---|
| `yarn install --immutable` | Pass |
| `yarn lint` | Pass |
| `yarn typecheck` | Pass |
| `yarn test` | Pass — 113 files / 559 tests |
| `yarn build:web` | Pass — 71 static pages, standalone server emitted |
| Dev runtime | Web `http://localhost:3000`, gateway `http://localhost:4000`, 8 migrations + seed applied |
| Browser POS flow | Login → add Butter Chicken → ₹336 order → Orders page; no console errors |

Production builds and the full test matrix must be rerun after all integration changes land.

## Required environment

Set these in the deployment platform, not in committed `.env` files. See `.env.example` for the full
list of optional integration settings.

| Variable | Web | Backend | Notes |
|---|---|---|---|
| `NODE_ENV` | `production` | `production` | Enables strict runtime validation. |
| `BACKEND_ORIGIN` | Yes | — | Absolute backend origin used by Next server rewrites. Must not be localhost. |
| `NEXT_PUBLIC_API_BASE_URL` | Yes | — | Normally `/api` when rewrites are used. |
| `NEXT_PUBLIC_SOCKET_URL` | Yes | — | Public WSS origin. |
| `CORS_ORIGIN` | — | Yes | Explicit comma-separated frontend/mobile-web origins; localhost is rejected in production. |
| `JWT_SECRET`, `JWT_REFRESH_SECRET` | — | Yes | Distinct, high-entropy, non-placeholder values. |
| `DATABASE_URL` | — | Yes | Prisma CLI and the default SQLite runtime read this directly. |
| `DATABASE_PROVIDER`, `POSTGRES_URL` | — | Yes | When the provider is `postgresql`/`postgres`, backend runtime clients and `yarn backup:db` prefer `POSTGRES_URL`. Prisma CLI/migrate still reads `DATABASE_URL`; see the PostgreSQL blocker below. |
| `PORT` | — | Yes | Defaults to 4000. |
| `EXPO_PUBLIC_API_BASE_URL`, `EXPO_PUBLIC_SOCKET_URL` | Built into mobile APK | — | Set to the public HTTPS API/socket origin for release builds. |
| `POS_UPDATE_URL` | — | — | Override the desktop update feed when packaging installers. |

### CI

`.github/workflows/ci.yml` runs install, lint, typecheck, all tests, web/backend production builds,
i18n/design audits, and a high-severity dependency audit on pushes and pull requests. It does not
deploy anything.

## Provider mapping (manual deployment only)

| Concern | Suggested provider | Required action before go-live |
|---|---|---|
| Web | Vercel or Node standalone host | Set web env above; build from `restaurant-pos/` with `yarn build:web`; serve `apps/web/.next/standalone/apps/web/server.js` and copy static/public assets (the build script prepares this). |
| Backend | Render/Fly/Railway or container host | Set backend env; run `yarn build:backend`; start `dist/gateway.js`; expose `/health`; configure TLS and CORS to the real web origin. |
| Database | PostgreSQL 15+ | **Blocker:** active Prisma schema and migration chain are SQLite-flavoured. Runtime clients now honour `POSTGRES_URL`, and manual `migration.postgres.sql` variants were added, but Prisma CLI/migrate still reads `DATABASE_URL`. Generate the client from `database/schema.postgres.prisma`, map CLI env correctly, and verify `prisma migrate deploy` on a clean database before production data is used. |
| Realtime | Same backend host/origin | Proxy `/socket.io` to the gateway; use WSS in the browser and release APK. |
| APK | EAS or signed local Gradle build | Release signing must come from platform secrets/keystore; no keystore or signing secret is committed. Validate install + launch + login on a real device. |
| Desktop | Installer host | Override `POS_UPDATE_URL`; validate packaged runtime startup against the production backend. |

## Remaining release blockers

1. **PostgreSQL production path** — canonical provider/migrations not verified; no live migration will be attempted here.
2. **Release credentials** — no Vercel/Render/Supabase/Cloudflare access was provided; deployment is not executed.
3. **Android release** — signing keystore/provisioning and a physical device test are required before claiming APK validation.
4. **Backup restore drill** — `yarn backup:db` now avoids credentials in `pg_dump` argv, sets `PGUSER`/`PGPASSWORD` from the connection URL, and prefers SQLite `VACUUM INTO`; an end-to-end restore drill remains to be scheduled by operations.
5. **Agent integrations** — theme/web/mobile/backend hardening changes must be merged and the full gate matrix rerun before this document can be marked green.

## Rollback

- Never mutate a live schema from this workstream. Take a verified backup first.
- Web/backend are stateless; roll back by redeploying the previous known-good artifact.
- Database rollback must use a tested, backward-compatible migration from `backend/prisma/migrations/`; never delete historical order/invoice/payment rows.
