# Installation

The repository pins Yarn 4.18.1 through Corepack. Enable it once as shown below, then run the
commands from `restaurant-pos/`.

## Corepack / Yarn 4.18.1

```bash
corepack enable
corepack prepare yarn@4.18.1 --activate
```

## Local development (PostgreSQL demo)

```bash
cd restaurant-pos
cp .env.example .env
docker compose up -d db            # PostgreSQL 16 on localhost:5432
corepack yarn install
corepack yarn prisma:generate
corepack yarn workspace @restaurant-pos/backend exec prisma db push
corepack yarn prisma:seed
corepack yarn dev
```

`.env.example` already points `DATABASE_URL` and `DIRECT_URL` at the local `docker-compose.yml`
service (`pos` / `pos` / `restaurant_pos`). Dev uses `prisma db push` because the older migrations
in `backend/prisma/migrations/` were authored in SQLite dialect; the schema is authoritative.

Web: http://localhost:3000. Backend: http://localhost:4000. Swagger: http://localhost:4000/docs.
Demo login: `admin@pos.com` / `password123`.

Staff may also sign in with a username. Seeded usernames are `admin`, `manager`, `cashier`, `waiter`,
`kitchen`, and `inventory`. Add or edit usernames and passwords from the Staff screen.

### Password reset email

The "Forgot password?" flow emails a 6-digit code through Gmail SMTP. Set these values in `.env`:

```bash
GMAIL_USER="your-address@gmail.com"
GMAIL_PASS="your-16-character-app-password"
MAIL_FROM="Sky View <your-address@gmail.com>"
```

Use a Google **App Password** (not the account password). Without these values the reset endpoint
still responds generically, but no email is delivered.

The active `backend/prisma/schema.prisma` uses PostgreSQL in both development and production.
Seeded data is demo-only; never use it in production.

## PostgreSQL production

1. Provision PostgreSQL 15+ (Supabase is used in the hosted environment) and create the database/user.
2. Keep `backend/prisma/schema.prisma` authoritative. `migration_lock.toml` now declares the
   `postgresql` provider; new migrations (including page-level access) are PostgreSQL SQL.
3. Set `DATABASE_PROVIDER=postgresql`, `DATABASE_URL` (transaction pooler, port 6543) and `DIRECT_URL`
   (session connection, port 5432), plus strong distinct values for `JWT_SECRET` and
   `JWT_REFRESH_SECRET`. See `.env.cloud.example`.
4. `render.yaml` deliberately does **not** run migrations during build or deploy. The live Supabase
   schema was synchronised once with `prisma db push`; future deploys must not migrate production
   implicitly.
5. The older `migration.sql` files were authored in SQLite dialect. A fresh `prisma migrate deploy`
   must be validated on a staging database before anyone adopts it; it is not part of the deploy
   pipeline. Development and tests use `prisma db push` against the schema directly.
6. Seed only a fresh demo environment with `yarn prisma:seed`; production data must not be seeded.
7. Build and start with `yarn build`, `yarn workspace @restaurant-pos/backend start`, and
   `yarn workspace @restaurant-pos/web start`.

## Mobile

See `apps/mobile/README.md`. Start Metro with:

```bash
yarn workspace @restaurant-pos/mobile start
```

EAS builds require an Expo account:

```bash
yarn workspace @restaurant-pos/mobile build:development
yarn workspace @restaurant-pos/mobile build:preview
yarn workspace @restaurant-pos/mobile build:production
```

## Desktop

See `apps/desktop/README.md`. Windows installer:

```bash
yarn workspace @restaurant-pos/desktop build:win
```

Artifacts are written to `apps/desktop/dist-installers/`. Set `POS_UPDATE_URL` for a real release
feed; local builds default to `http://localhost:4000/updates`.
