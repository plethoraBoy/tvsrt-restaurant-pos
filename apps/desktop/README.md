# Restaurant POS — Desktop (`apps/desktop`)

Secure Electron shell for the Restaurant POS web application. The renderer is always the Next.js app; this package adds validated IPC, hardware adapters, an offline queue, encrypted local storage, background sync, and auto-update support.

## Security model

- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`.
- The renderer can only call an explicit channel allowlist. Every IPC request is validated with Zod schemas from `@restaurant-pos/validation` plus local schemas built with the same library.
- There are **no** generic filesystem, process, or shell channels. External links are opened in the OS browser via an allowlist (`https:`, `http:`, `mailto:`, `tel:`); navigation away from the app origin is blocked.
- Tokens are encrypted with Electron `safeStorage` and are never returned to the renderer. Only `hasTokens()` is exposed.
- Theme is exactly `light | dark | system`; locale is exactly `en | ta` (values come from `@restaurant-pos/configuration` and shared locale files).

## Development

The shell loads `http://localhost:3000/` in development. Start the web and backend apps separately, then:

```bash
yarn workspace @restaurant-pos/desktop dev
```

Useful environment overrides:

| Variable | Default | Purpose |
| --- | --- | --- |
| `POS_WEB_URL` | `http://localhost:3000/` | Loopback-only web URL |
| `POS_API_URL` | `http://localhost:4000/api` | Backend base URL for background sync |
| `POS_THEME` | `system` | `light`, `dark`, or `system` |
| `POS_LOCALE` | `en` | `en` or `ta` |
| `POS_FULLSCREEN` | `true` | Launch fullscreen |
| `POS_OFFLINE` | `true` | Enable background sync polling |
| `POS_AUTO_UPDATE` | `true` | Enable packaged updater |
| `POS_UPDATE_URL` | — | Update feed URL |
| `POS_RECEIPT_WIDTH` | `80mm` | `58mm` or `80mm` |
| `POS_PRINTER_CONNECTION` | `native` | `native`, `usb`, `bluetooth`, `network` |
| `POS_SCANNER_ENABLED` | `false` | Enable keyboard-wedge scan observer |
| `POS_SCANNER_MIN_LENGTH` | `3` | Minimum barcode length |
| `POS_SCANNER_MAX_LENGTH` | `128` | Maximum barcode length |
| `POS_SCANNER_KEY_DELAY` | `200` | Max gap between wedge keystrokes (ms) |
| `POS_DESKTOP_WEB_PORT` | `4310` | Port used by the bundled Next.js server |

A `startup.json` file in Electron's `userData` directory can provide the same non-secret settings. Renderer-facing startup config omits the update feed URL.

## Preparing the Next.js build

The desktop app does not contain a copied frontend. Package one of these outputs into `resources/web`:

### Next.js standalone (preferred)

1. In the web app, set `output: "standalone"` and build it. This setting lives in `apps/web/next.config.ts`, which is outside this package's permitted change scope, so it must be enabled there separately.
2. Run `yarn run prepare:web` in this directory (or run any packaging script, which calls it automatically). It copies the standalone output plus `.next/static` and `public` into `resources/web`:

```text
apps/desktop/resources/web/
└── standalone/
    ├── server.js
    ├── .next/static/
    └── public/
```

The main process starts `server.js` with `ELECTRON_RUN_AS_NODE=1`, `HOSTNAME=127.0.0.1`, and `POS_API_BASE_URL`, then loads the loopback URL. It stops only the child process it started when the app quits.

`prepare:web` fails fast when neither `apps/web/.next/standalone/server.js` nor `apps/web/out/index.html` exists. This prevents installers from being produced without a bundled web application. An already-populated `resources/web` is reused as-is.

### Static export fallback

If the web app uses `output: "export"`, copy the export contents so `resources/web/index.html` exists. The shell loads it as a `file://` URL with a restricted file-prefix navigation policy.

`POS_WEB_URL` is allowed in packaged builds only when it resolves to a loopback host, for local smoke tests.

## Build and install

```bash
yarn workspace @restaurant-pos/desktop build          # compile main + preload to dist/
yarn workspace @restaurant-pos/desktop prepare:web    # copy Next.js output into resources/web
yarn workspace @restaurant-pos/desktop build:win      # Windows NSIS installer (x64, arm64)
yarn workspace @restaurant-pos/desktop build:mac      # macOS dmg + universal zip
yarn workspace @restaurant-pos/desktop build:linux    # Linux AppImage + deb
yarn workspace @restaurant-pos/desktop build:unpacked # directory build for smoke testing
yarn workspace @restaurant-pos/desktop typecheck
yarn workspace @restaurant-pos/desktop test
```

Installers are written to `apps/desktop/dist-installers`. Windows uses per-user NSIS by default with optional installation-directory selection and desktop/start-menu shortcuts. macOS and Linux targets are configured in `electron-builder.yml`.

For auto-updates, set `POS_UPDATE_URL` when building so the `publish` provider has a valid feed URL, or replace the generic provider with a GitHub provider in `electron-builder.yml`. `electron-updater` is loaded dynamically; a missing feed or updater failure never prevents the POS from starting.

## Renderer bridge

`window.posDesktop` exposes:

- `app.getInfo()`, `app.getStartupConfig()`, `app.openExternal(url)`
- `preferences.get/set/onChange()` (Light/Dark/System, EN/TA)
- `cache.get/set/onChange()` with allowlisted keys
- `offline.enqueue/list/remove/clear/retry/onChange()`
- `hardware.getStatus/printReceipt/printKitchenTicket/openDrawer/showCustomerMessage/configureScanner/onStatus()`
- `scanner.onScan()`
- `sync.getStatus/trigger/onStatus()`
- `auth.setTokens/clearTokens/hasTokens()`
- `updater.getStatus/check/download/install/onStatus()`

All methods return results through a typed wrapper; validation or hardware errors reject with a coded error instead of throwing across the context bridge.

## Hardware adapters

- Receipt formatting uses the shared 58mm/80mm character widths and shared money formatting.
- Native printing renders an isolated hidden window and calls `webContents.print`.
- USB, Bluetooth, and network printers use deterministic stubs by default; `PrinterTransport` can be replaced with a native writer without changing IPC contracts.
- Keyboard-wedge scanners are observed from the preload without intercepting keystrokes. HID scanners are an explicit unavailable stub.
- Cash drawer and customer display adapters are also deterministic stubs with injectable writers.
- Every adapter returns `HardwareStatusView` data and converts exceptions into structured `error` statuses; no hardware failure can crash the main process.

## Offline queue

Operations are stored in `pos-desktop.json`, deduplicated by idempotency key, and retried with exponential backoff from `@restaurant-pos/shared` (`SYNC_CONFIG`) and status transitions from `@restaurant-pos/business-logic` (`nextSyncStatus`). `SyncService` polls for online work and posts through `@restaurant-pos/api-client` using encrypted tokens held only in the main process.
