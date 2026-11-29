# Architecture audit — 2026-11-30

## Verified topology

```
Web (Next.js 16, apps/web) ----\
Mobile (Expo/RN, apps/mobile) ---> API clients -> Next.js /api rewrite (web only)
Electron (apps/desktop) --------/                         |
                                                          v
                                    Rust Axum (tvsrt-backend/rust-backend)
                                    middleware: auth -> rate limit -> request log
                                    routers + generic CRUD fallback
                                                          |
                                                          v
                                          PostgreSQL (Supabase, public schema)
```

- Web: `apps/web/next.config.ts` rewrites `/api/*` to `BACKEND_ORIGIN`, default
  `https://skyview-all-api.onrender.com`.
- Mobile: `@restaurant-pos/api-client` with SecureStore tokens and SQLite outbox.
- Desktop: Electron main process owns HTTP + `safeStorage` tokens; IPC bridge to renderer.
- Backend: Axum 0.7, SQLx 0.8 (runtime SQL), JWT HS256, bcrypt, dotenvy.
- Database: Supabase PostgreSQL 17.12; `public` schema, 58+ tables, RLS enabled on all
  tables with no policies; backend connects as `postgres` (`rolbypassrls=true`).

## Local run fact

The repo `.env` has `DATABASE_URL=postgresql://...@127.0.0.1:5432`, but no local
Postgres is installed. The working local backend was started with the Supabase
URL overridden in the process environment only, with `AUTO_MIGRATE=false`.

## Known architectural constraints

- No local DB in this environment; no JDK for Android; no printer hardware.
- Deployed Render service still serves an older binary than the repository HEAD.
- Root `tsvrt-website` repo is a separate static marketing site, not part of POS.
