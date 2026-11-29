# Live Tables and Table Management redesign (2026-11-30)

## Change

- `apps/web/src/components/tables/TableFigure.tsx` (new): shared floor visual with four seats,
  a circular number plate and a status chip. Styled with Tailwind tokens.
- `apps/web/src/components/tables/LiveTableView.tsx`: floor selector, number search, refresh,
  and a responsive grid of real table cards. Status comes from `liveStateForTable` over
  `/orders/by-tables`; running tables show elapsed minutes derived from the oldest active
  order's `createdAt`. Each card is a native button opening the existing order sheet.
- `apps/web/src/app/[locale]/(app)/tables/page.tsx`: editor only. Floor create/add-table,
  move/status/delete and a single floor editor. Merge, transfer, split, order ledger and the
  duplicate table grid are removed; serving lives on Live Tables.
- `apps/web/src/components/tables/FloorEditor.tsx`: uses the same `TableFigure` visual; the
  uppercase status legend label is removed; move/status/delete controls and tests are kept.
- `apps/web/src/lib/tables/api.ts`: `createFloor` for `POST /floors`.
- `apps/web/src/components/layout/AppLayout.tsx`: exactly one nav link is active, so
  `/tables/live` no longer also highlights Table Management.

## Dev backend connection

`apps/web/.env.local` now sets `BACKEND_ORIGIN=http://127.0.0.1:4000`. The standalone web server
is started with that variable set explicitly (standalone `server.js` does not load `.env.local`).
The Rust backend runs detached on 4000 against the Supabase pooler supplied by the owner, with
`AUTO_MIGRATE=false` because the shared database already has schema data and the bundled
migration fails on an existing `RolePermission` foreign key.

## Verified

| Command / check | Result |
| --- | --- |
| `bun run typecheck:web` | exit 0 |
| `bun run test:web` | 92 files, 436 tests passed |
| `bun run build:web` | compiled, 275 static pages, standalone server prepared |
| `bun run prepare:web` (apps/desktop) | copied the new build into `resources/web` |
| `GET http://127.0.0.1:4000/health` | `{"database":true,"status":"ok"}` |
| `GET http://127.0.0.1:3000/api/health` | `{"database":true,"status":"ok"}` through the web rewrite |
| Socket proxy log | target `127.0.0.1:4000`, confirming the web app uses the local backend |

## Unresolved

- Login against the local backend returns 401 for the documented demo users
  (`admin@pos.com`, `admin@skyview.com`, `admin`, `manager@pos.com` with `password123`),
  so an authenticated screenshot with real floor data was not captured. Need valid credentials
  for this database, or permission to seed/reset a demo password.
- The backend process is detached; it will need restarting after a machine reboot.
