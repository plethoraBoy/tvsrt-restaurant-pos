# Frontend → production backend connection

## What is already wired

- `apps/web/next.config.ts` rewrites `/api/*` to `BACKEND_ORIGIN` (default
  `https://skyview-all-api.onrender.com`). Route groups (`auth`, `catalog`, `orders`,
  `analytics`) can each be pointed at a separate origin with `CORE_API_ORIGIN`,
  `CATALOG_API_ORIGIN`, `ORDERS_API_ORIGIN`, `ANALYTICS_API_ORIGIN`; each falls back to
  `BACKEND_ORIGIN`.
- `apps/web/src/proxy.ts` proxies `/socket.io` to the same origin.
- Browser code calls the same-origin `/api` path (`NEXT_PUBLIC_API_BASE_URL=/api`), so no
  CORS change is needed in production.
- `.env.cloud.example` contains the exact production variable names for Vercel.

## Required production environment (Vercel web project)

```text
BACKEND_ORIGIN=https://skyview-all-api.onrender.com
NEXT_PUBLIC_API_BASE_URL=/api
NEXT_PUBLIC_SOCKET_URL=wss://skyview-all-api.onrender.com
```

Optional split-service overrides (only when the monolith is not used):

```text
CORE_API_ORIGIN=...
CATALOG_API_ORIGIN=...
ORDERS_API_ORIGIN=...
ANALYTICS_API_ORIGIN=...
```

## Verification checklist (cannot be completed locally)

1. `curl -i https://skyview-all-api.onrender.com/health` — must return 200.
2. Deploy with the variables above, then `curl -i https://<frontend>/api/health` — the rewrite must
   proxy successfully (no 404/502).
3. Sign in with a real production account in the deployed frontend; confirm `/api/auth/me`,
   menu, orders and reports return data.
4. Confirm the browser socket connects using `NEXT_PUBLIC_SOCKET_URL`.

## Local blockers observed 2026-11-29

- The sibling `tvsrt-backend` repository is **not present** on this machine, so no local backend
  can be started from here.
- The default Render origin was unreachable from the browser/dev server (`ECONNABORTED`,
  `ECONNRESET` while proxying `/socket.io`).
- No production credentials or `.env` file were provided, so sign-in against production could not
  be verified. No result was invented.
