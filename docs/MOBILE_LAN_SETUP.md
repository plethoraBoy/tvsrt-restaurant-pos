# Mobile POS — LAN / desktop setup

The Expo app never opens a database connection. It talks only to the POS HTTP API through the desktop's bundled Next server on port **3000**; that server proxies `/api` to the configured backend.

```text
phone / tablet --http--> desktop <lan-ip>:3000/api --proxy--> Production API (default)
                                |                       \---> or local gateway 127.0.0.1:4000
                          X-Pairing-Token
```

The installed desktop uses the deployed API (`https://skyview-all-api.onrender.com`) by default, so it needs no local database or runtime env file. Local mode is opt-in (see §2). The web admin page **Admin → Mobile server** shows the active `API mode`.

## 1. Development (unpackaged desktop)

1. Start the desktop app: `corepack yarn dev:desktop`. It starts the managed backend (`yarn workspace @restaurant-pos/backend dev`) and the Next server.
2. Copy the repo `.env` values into the desktop process environment; the managed gateway inherits them. Required at minimum: `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `CORS_ORIGIN`. Apply migrations (`yarn prisma:migrate`) and seed dev PINs (`yarn prisma:seed`, PIN `1234`) on the deployment database.
3. Set `POS_PAIRING_TOKEN` in the desktop environment if you want LAN enforcement. The same value is injected into the gateway middleware and shown on **Admin → Mobile server**. Mobile clients must enter it during pairing. If unset, the backend does not enforce pairing (existing browser/dev flows keep working).
4. Find the desktop LAN IPv4 (`ipconfig` → Wi-Fi adapter, e.g. `192.168.1.24`). Confirm from another device that `http://<lan-ip>:3000/health` responds.
5. Allow inbound TCP **3000** on **Private networks** in Windows Firewall. Do not expose port 4000 to the LAN.
6. Start Metro on the LAN: `corepack yarn workspace @restaurant-pos/mobile start -- --host lan`. Use a development build (`yarn workspace @restaurant-pos/mobile android`) for camera/network plugins.
7. On the phone/tablet (same Wi-Fi, no guest isolation or VPN): scan the pairing QR or enter `<lan-ip>:3000`, enter the pairing token, then sign in with a staff PIN.

## 2. Packaged desktop

`corepack yarn build:desktop` runs, in order:

1. `backend build` (Prisma generate + TypeScript + static assets),
2. `scripts/bundle-backend-runtime.mjs` — stages the compiled gateway with a **production-only** `node_modules` closure resolved from the repo `yarn.lock`, plus the generated Prisma client, into `apps/desktop/resources/backend-runtime`,
3. `web build` with `BACKEND_ORIGIN=https://skyview-all-api.onrender.com` so `/api` proxies to production,
4. `desktop build:win` — electron-builder copies the staged folder as `resources/backend-dist`.

**Local mode (optional):** build with `DESKTOP_BACKEND_ORIGIN=http://127.0.0.1:4000 node scripts/build-desktop-prod.mjs`, then set `POS_MANAGED_BACKEND=1` in the process environment or in the runtime env file below so the desktop also spawns and manages the local gateway. Dev/unpackaged builds always use local mode.

The installer does **not** contain secrets. Local mode needs this file with the deployment's real values (production mode does not):

Windows: `%APPDATA%\Skyview POS\backend.env`
macOS: `~/Library/Application Support/Skyview POS/backend.env`

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DB
DIRECT_URL=postgresql://USER:PASSWORD@HOST:5432/DB
JWT_SECRET=<deployment secret>
JWT_REFRESH_SECRET=<deployment secret>
CORS_ORIGIN=http://<lan-ip>:3000
POS_PAIRING_TOKEN=<pairing token shown in Admin → Mobile server>
```

`POS_BACKEND_ENV_FILE=/absolute/or/userData-relative/path.env` overrides the default path. Values in this file override process-environment values; `PORT`, `HOSTNAME` and `ELECTRON_RUN_AS_NODE` are always managed by the desktop. Nothing from the file is written to logs.

Keep the same `POS_PAIRING_TOKEN` in the desktop environment (or in this file, which is merged into both the gateway and the desktop's LAN status page) and in the mobile client. The database must already have the mobile migration applied (`User.pinHash`, `Order.clientId`, `TaxConfig.updatedAt`) and staff PIN hashes seeded.

To build against the deployed Render API instead: set `DESKTOP_BACKEND_ORIGIN` to that origin and set `POS_SKIP_MANAGED_BACKEND=1` at runtime so no local gateway is spawned.

## 3. Pairing details

- Pairing QR/deep link accepts a bare `http://<ip>:3000/api`, a JSON payload, or `skyview-pos://pair?url=...&token=...`.
- **Admin → Mobile server** renders a scannable QR containing a JSON payload with the canonical API URL and the current pairing token (uses the web app's existing `qrcode.react` dependency). A "Copy pairing code" button is provided for manual transfer.
- mDNS is intentionally skipped; manual IP / QR is the discovery path.
- The mobile API client sends `X-Pairing-Token` on every request, including health probes and token refresh.

## 4. Device QA checklist

1. **Pairing:** header badge goes online; restart restores saved pairing/session from Secure Store; wrong token shows a friendly pairing error.
2. **Login:** pick/type a staff user, 4–8 digit PIN (dev seed `1234`), haptic feedback on success/failure.
3. **Sell (phone):** 2-column FlashList, search + category chips, quick-add haptics, floating cart bar → bottom sheet, barcode scan matches `MenuVariant.sku`, unknown SKU toast.
4. **Sell (tablet):** 3 columns (4 at ≥1280dp), permanent right cart panel, rotate to reflow.
5. **Checkout:** cash/card/UPI, change in integer minor units, success animation, receipt sheet, idempotency key sent as both `clientId` and `Idempotency-Key`.
6. **Offline:** enable Airplane mode at checkout → "sale saved offline", badge shows pending count; restore Wi-Fi → queue flushes order-then-payment, badge returns to zero, no duplicate order on desktop.
7. **Orders / refunds:** filters, detail sheet, refund gated by `payments.refund`; retrying a refund with the same key does not double-refund.
8. **Products / stock, Reports, Shift, Settings:** role gating, low-stock list, dependency-free bars, cash variance, theme + language, print-via-desktop placeholder.
9. Windows Firewall: block port 3000 and confirm the app shows a friendly offline state; re-allow and confirm recovery.

## 5. Troubleshooting a packaged app that will not open

- Main-process logs are written to `%APPDATA%\Skyview POS\logs\desktop.log`.
- If the log shows `Cannot find module ... better_sqlite3.node`, rebuild with `node scripts/build-desktop-prod.mjs`: the native addon must stay external to the esbuild bundle and be unpacked from `app.asar` (see `scripts/esbuild-options.mjs` and `electron-builder.yml`).
- A missing `backend.env` no longer blocks the window: the managed gateway starts in the background and its status appears on **Admin → Mobile server**. If main-process startup still fails, a visible error window is shown instead of a silent background process.
- The managed gateway is optional: set `POS_SKIP_MANAGED_BACKEND=1` when using a remote API fallback.

## 6. Known limits

- The bundled gateway needs an existing PostgreSQL deployment; it does not ship a database.
- Staff PIN hashes must exist server-side (`prisma/seed.ts` is the dev source).
- True USB/Bluetooth mobile printers are not included; printing is routed via the desktop.
- Installers are unsigned; auto-update is configured for GitHub releases but not live-verified until assets are published.
