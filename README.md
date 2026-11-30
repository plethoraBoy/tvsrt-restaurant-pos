# Skyview POS — clients

Next.js web application, Expo mobile client, and Electron shell for Skyview POS.
There is no application backend in this repository: all business logic, database
access, authentication, and authorization live in the sibling Rust/Axum
workspace at `../tvsrt-backend`. Supabase PostgreSQL is the single database.

## Workspaces

- `apps/web` — Next.js 16 App Router web POS and admin UI
- `apps/mobile` — Expo / React Native Android client (not a root Bun workspace)
- `apps/desktop` — Electron shell with hardware bridge (not a root Bun workspace)
- `apps/tauri` — experimental Tauri shell (untracked work in progress)
- `packages/*` — shared UI, tokens, types, validation, business and offline helpers
- `tests/` — workflow, KDS, POS and offline QA harness (not a root Bun workspace)

`apps/backend/` contains one mirrored helper for CSV export, not a server.

## Local development

```bash
cp .env.example .env
bun install --frozen-lockfile
bun run dev:web                 # web on :3000
```

From `../tvsrt-backend`, start the gateway and the services it routes to:

```bash
cargo run -p skyview-api-gateway   # :8000
cargo run -p skyview-identity-service  # :8001
# remaining services :8002–:8012, see ../tvsrt-backend/README.md
```

The web app calls the gateway at `NEXT_PUBLIC_API_BASE_URL` and rewrites
browser-relative `/api/<module>` paths to `BACKEND_ORIGIN`. Both `/api/<module>`
and `/api/v1/<module>` reach the same Axum handlers. `/api/health` maps to the
gateway's `/health`.

Development seed credentials (development only): `admin@pos.com / password123`.

## Testing and builds

```bash
bun run typecheck:web
bun run --filter @restaurant-pos/web lint
bun run test:web
bun run build:web
```

## Capabilities

- Offline-first POS queues with idempotency keys and IndexedDB/SQLite persistence
- KDS station routing, floor/table management, inventory batches, loyalty and reports
- GST-compliant invoices, EN/TA receipts, thermal output and WhatsApp links
- Light/Dark/System appearance from one shared token system (`DESIGN.md`)

## Documentation

Current-state documents:

- `DESIGN.md` — design system and token rules
- `AGENTS.md` — ownership and engineering rules
- `docs/engineering/` — application inventory, architecture and test reports
- `docs/progress/` — checklist, blockers and CRUD matrix
- `../tvsrt-backend/README.md` and `../tvsrt-backend/docs/microservices/` — backend contracts

Older files under `documentation/`, `docs/enterprise/` and `docs/rework/` are
historical records of the former Express/NestJS backend and are not a description
of the running system.
