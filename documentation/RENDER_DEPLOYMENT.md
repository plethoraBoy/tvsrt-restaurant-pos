# Render deployment — five API services + Supabase + Vercel frontend

The root `render.yaml` Blueprint deploys the POS backend as **five independent
Web Services**. All five share your **Supabase Postgres** database and the same
built artifact; `API_SERVICE` selects which Nest modules each process loads.
The frontend origin is `https://theskyview.vercel.app`.

| Service | `API_SERVICE` | Owns |
| --- | --- | --- |
| `skyview-all-api` | `all` | **Every backend API** — for mobile/desktop clients that use one base URL |
| `skyview-core-api` | `core` | `/api/auth`, `/api/users`, `/api/roles`, `/api/permissions`, `/api/branches`, `/api/settings` |
| `skyview-catalog-api` | `catalog` | `/api/menu-items`, `/api/categories`, `/api/menu-csv`, `/api/ingredients`, `/api/inventory`, `/api/recipes`, `/api/waste` |
| `skyview-orders-api` | `orders` | `/api/orders`, `/api/payments`, `/api/invoices`, `/api/kitchen`, `/api/floors`, `/api/reservations`, `/api/pos-drafts` |
| `skyview-analytics-api` | `analytics` | `/api/reports`, `/api/customers`, `/api/loyalty`, `/api/audit`, `/api/enterprise`, `/api/integrations`, `/api/automation` |

All five run the same Express gateway; Socket.IO is hosted by the **core** service.

## 1. Supabase connection strings

In Supabase: **Project Settings → Database → Connection strings**.

Use these two values (Supabase's Prisma setup):

```bash
# DATABASE_URL — Transaction pooler, port 6543, append ?pgbouncer=true
DATABASE_URL="postgresql://postgres.[PROJECT-REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres?pgbouncer=true"

# DIRECT_URL — Session pooler / direct, port 5432, for migrations
DIRECT_URL="postgresql://postgres.[PROJECT-REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:5432/postgres"
```

- `pgbouncer=true` is required: Prisma's prepared statements do not survive
  transaction-mode pooling.
- If your Supabase project is IPv4-only, use the direct `db.[PROJECT-REF].supabase.co`
  host for `DIRECT_URL` instead.
- The Blueprint marks both as `sync: false`, so you paste them in the Render
  dashboard when applying it — the passwords are never committed to Git.

## 2. Permissions you need before deploying

**GitHub / Git provider**
- Connect the repo that contains `render.yaml` at its root.
- Authorize Render's GitHub integration for that repository (read access to
  contents + webhooks for automatic deploys). For an organisation repo, the
  Render GitHub App must be installed by an org admin.
- The Blueprint pins `branch: main`, so push your changes to `main` first.

**Render workspace**
- Use an account that can create Web Services and manage environment variables.
- `sync: false` variables (`DATABASE_URL`, `DIRECT_URL`) are prompted for during
  Blueprint setup; only someone with env-var access can enter or change them.
- JWT secrets live in the shared `skyview-api-secrets` environment group with
  `generateValue: true`. All five services must use the **same** secrets or a
  token minted by one service will be rejected by another. Do not paste the
  `.env` values into Render.

**Supabase network access**
- Supabase must allow connections from Render's IPs. On the free tier this is
  open by default; if you enabled IP restrictions, add Render's egress IPs.

## 3. Deploy

1. Push `render.yaml` and the backend/web changes to `main`.
2. Render Dashboard → **New → Blueprint** → select the repo → select
   `render.yaml` at the repo root → **Apply**.
3. When prompted, paste the Supabase `DATABASE_URL` and `DIRECT_URL` from step 1.
   `CORS_ORIGIN` is already set to `https://theskyview.vercel.app`.
4. Wait for all five builds. Each starts with `node dist/gateway.js`.
5. **Database schema (first deploy only).** The committed
   `backend/prisma/migrations` are SQLite-flavoured and cannot be applied to
   Postgres (`documentation/INSTALLATION.md:49-51`). Pick one:
   - Clean: locally back up and clear `backend/prisma/migrations`, set
     `DATABASE_URL`/`DIRECT_URL` to the Supabase strings, run
     `corepack yarn workspace @restaurant-pos/backend exec prisma migrate dev --name init`,
     review and commit the new migration, then apply it once with
     `prisma migrate deploy`.
   - Quick demo: run `prisma db push --skip-generate` once against Supabase.
     No migration history, but the schema is created.
6. Verify each service:
   - `https://<service>.onrender.com/health` → `{"status":"ok"}`
   - `https://<service>.onrender.com/docs` → Swagger UI
   - `https://skyview-orders-api.onrender.com/api/orders` → `401` without a
     token (correct), not `404` (wrong service).

## 4. Connect the frontend

The Next.js web app calls one same-origin `/api` path (`apps/web/next.config.ts`).
When deployed with only the `skyview-all-api` service, set these on the
**Vercel** deployment (`theskyview.vercel.app`):

```bash
BACKEND_ORIGIN=https://skyview-all-api.onrender.com
NEXT_PUBLIC_API_BASE_URL=/api
NEXT_PUBLIC_SOCKET_URL=wss://skyview-all-api.onrender.com
```

Leave `CORE_API_ORIGIN`, `CATALOG_API_ORIGIN`, `ORDERS_API_ORIGIN` and
`ANALYTICS_API_ORIGIN` unset — they fall back to `BACKEND_ORIGIN`. If you later
deploy the four split services, set all five origins as follows:

```bash
BACKEND_ORIGIN=https://skyview-core-api.onrender.com
CORE_API_ORIGIN=https://skyview-core-api.onrender.com
CATALOG_API_ORIGIN=https://skyview-catalog-api.onrender.com
ORDERS_API_ORIGIN=https://skyview-orders-api.onrender.com
ANALYTICS_API_ORIGIN=https://skyview-analytics-api.onrender.com
NEXT_PUBLIC_SOCKET_URL=wss://skyview-core-api.onrender.com
```

`CORS_ORIGIN` on the backend service(s) already allows both the marketing site
(`https://theskyview.vercel.app`) and the POS frontend
(`https://tsvrt-web.vercel.app`). Add more origins as a comma-separated list if
you also deploy a mobile-web client.

Mobile and desktop clients use a single base URL from `@restaurant-pos/api-client`.
Point them at the `skyview-all-api` service (it exposes every endpoint):

```bash
EXPO_PUBLIC_API_BASE_URL=https://skyview-all-api.onrender.com/api
EXPO_PUBLIC_SOCKET_URL=wss://skyview-all-api.onrender.com
```

### Live URL summary (`https://skyview-all-api.onrender.com`)

| Client | Configured in | Value |
| --- | --- | --- |
| Web (Vercel) | `apps/web/next.config.ts` + `proxy.ts` production default, or `BACKEND_ORIGIN` | `https://skyview-all-api.onrender.com` |
| Mobile (EAS) | `EXPO_PUBLIC_API_BASE_URL` | `https://skyview-all-api.onrender.com/api` |
| Desktop (packaged) | `apps/desktop/src/config/startup.ts` | `https://skyview-all-api.onrender.com/api` |

Development builds continue to use `http://localhost:4000`.

## 5. Post-deploy checklist

- [ ] All five `/health` endpoints return `{"status":"ok"}`
- [ ] Login works through the web app (`/api/auth/login` → core service)
- [ ] Menu screen loads (`/api/menu-items` → catalog service)
- [ ] Placing an order works (`/api/orders` → orders service)
- [ ] Reports load (`/api/reports` → analytics service)
- [ ] `/socket.io` handshake succeeds (core service)
- [ ] Browser console on `https://theskyview.vercel.app` has no CORS or 404 errors

## Troubleshooting

- **`EROFS: read-only file system, unlink '/usr/bin/pnpm'` during build** — caused
  by `corepack enable`, which tries to write to `/usr/bin`. Do not use it on
  Render. `corepack yarn install --immutable` works on its own because
  `package.json` declares `packageManager: yarn@4.18.1`.
- **Config error on startup** — check `JWT_SECRET`, `JWT_REFRESH_SECRET` and
  `CORS_ORIGIN`; they must be present, non-placeholder and (for the JWT pair)
  different.
- **Supabase connection failure with a special-character password** — URL-encode
  it (e.g. `@` → `%40`).

## Notes

- Every Web Service is billed separately. The paid `0.5c-512mb` plan is used
  because free services sleep and cannot run one-off jobs. Supabase is billed
  separately by Supabase.
- Adding a new controller prefix requires updating both `SERVICE_MODULES` and
  `apiRouteGroups`.
- To go back to a single backend, point the web app only at `skyview-all-api`
  (leave the four per-service origins unset — everything falls back to
  `BACKEND_ORIGIN`) and delete the other four services from the Blueprint.
