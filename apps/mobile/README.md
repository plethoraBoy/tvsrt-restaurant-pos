# Skyview POS — Mobile (Expo SDK 58)

A native React Native + Expo Router app for Android and iOS. It is **not** a WebView. The new
tablet-friendly shell has six tabs — **Sell, Orders, Products, Reports, Shift, Settings** — built
with the shared NativeWind design system. Tabs are derived from backend-issued permissions via
`useAccess`; unknown or empty grants show no tabs (fail closed).

## Prerequisites

- Node `>=22.13.0` and Yarn `4.18.1` (repo `packageManager`)
- Yarn install from the workspace root: `yarn install`
- Expo CLI ships with the project; EAS is invoked on demand with `yarn dlx eas-cli`
- Android Studio / Xcode for local builds, or an EAS account for cloud builds

## Run locally

From `restaurant-pos/apps/mobile`:

```bash
yarn start       # Expo dev server (QR in terminal)
yarn android     # Android emulator / connected device
yarn ios         # iOS simulator (macOS)
yarn web         # Optional Metro web target
```

Use a **development build** (not stock Expo Go) for camera barcode scanning, push notifications,
and production-like pairing. Install the dev client from EAS, then `yarn start` and open the project
in that client.

## Connect the phone/tablet to the desktop backend

1. Start the desktop app/backend on the host computer. Note its LAN IPv4 address (for example
   `192.168.1.20`) and the API port (default `3000`).
2. On the device, open **Connect** and scan the QR code shown in the desktop app, or type
   `192.168.1.20:3000`. The app canonicalizes it to `http://192.168.1.20:3000/api`.
3. Enter the pairing token if `POS_PAIRING_TOKEN` is set on the backend, then tap **Connect**.
4. Sign in with a user PIN. **Settings → Server connection → Check connection** re-probes
   `/health` and a protected route.

The pairing token is stored in secure storage and added to every request as `X-Pairing-Token`.
It is never displayed in Settings and never logged.

### Addresses that will not work

| Target | Why | Use instead |
| --- | --- | --- |
| `localhost` / `127.0.0.1` on the phone | Points at the phone, not the desktop | The desktop's LAN IP |
| Android emulator `10.0.2.2` | Emulator-only alias | Physical device on Wi-Fi for QA |
| `https://` for a LAN IP | LAN backend serves plain HTTP | `http://<ip>:3000/api` |

### LAN / firewall troubleshooting

- **Both devices must be on the same Wi-Fi** (no guest-network isolation / AP client isolation).
  Disable VPNs on the phone and confirm the desktop is not on a different VLAN.
- On Windows, allow Node through **Windows Defender Firewall → Allow an app** for **Private
  networks**, or add an inbound TCP rule for port `3000`. On macOS, confirm **System Settings →
  Network → Firewall** is not blocking Node.
- Verify from another device on the same Wi-Fi: open `http://<desktop-ip>:3000/health` in a
  browser. If that fails, the problem is the desktop/firewall, not the app.
- If the backend runs on a different port, include it explicitly: `192.168.1.20:4000`.
- If **Check connection** says "Pairing failed", the token is wrong or belongs to another backend;
  scan the current desktop QR code. If it says "Can't reach the server", re-check Wi-Fi, firewall,
  and the IP address.
- If a network change breaks the connection, **Settings → Change server** scans a fresh QR code;
  **Forget server** clears the pairing and returns to Connect.
- mDNS discovery is not enabled in this build. Manual entry and QR are the supported paths.

## EAS builds

Initialize once from this directory:

```bash
yarn dlx eas-cli init
yarn dlx eas-cli secret:create --scope project --name EXPO_PUBLIC_API_BASE_URL --value http://<desktop-ip>:3000/api
```

Then:

```bash
yarn build:development   # development client
yarn build:preview       # internal APK + IPA
yarn build:production    # store-ready AAB + IPA
```

Direct APK/AAB without EAS queues:

```bash
yarn build:apk           # expo export + local APK (scripts/build-apk.mjs)
yarn build:aab           # Android App Bundle
yarn dlx eas-cli build -p android --profile preview --output ./build-preview.apk
yarn dlx eas-cli build -p ios --profile production --output ./build-production.ipa
yarn dlx eas-cli submit -p android --profile production
```

The API URL override in `.env.example` is only needed for a fixed/deployed backend; LAN pairing
stored on the device takes precedence.

On Windows, the New Architecture codegen object paths can exceed the classic 260-character
limit. Enable long paths, install Android SDK CMake **3.31.6** (Ninja 1.12+), and set
`MOBILE_APK_TEMP_ROOT=C:\s` for this build script. `scripts/build-apk.mjs` automatically injects
that Ninja path into the generated Gradle project. The default build targets all four ABIs;
for a faster single-ABI test build set `MOBILE_APK_ARCHS=arm64-v8a`.

## Scripts

| Script | Command |
| --- | --- |
| `typecheck` | `tsc --noEmit` |
| `test` | Vitest suite in `tests/` |
| `lint` | `expo lint` |
| `doctor` | `expo-doctor` |
| `build` | `expo export --platform android` |

Run `yarn typecheck && yarn test && yarn lint` before every build.

## Feature notes

- **Orders** — `GET /orders` with server + local search/status filters, `FlashList`, skeleton/empty/
  error states, order detail sheet, and refund/return via `POST /payments/refund` with an
  idempotency key. The refund action requires `payments.refund` and is hidden otherwise.
- **Products** — item prices from `GET /menu-items`, ingredient levels from
  `GET /ingredients/inventory`, and SKU lookup against `MenuVariant.sku` using the shared barcode
  scanner. Stock needs `inventory.view`; lookup needs `menu.view`.
- **Reports** — `GET /reports/dashboard` + `GET /reports/sales` mapped to integer minor units;
  dependency-free `View` bar charts for sales by day and top items; shift summary includes the cash
  breakdown.
- **Shift** — `GET/POST /users/shifts` and `PUT /users/shifts/:id` for open/close with a cash count.
  Variance is shown as a signed integer in minor units (surplus positive, short negative).
- **Settings** — saved server connection and re-probe, honest "Print via desktop" placeholder,
  Light/Dark/System theme, English/தமிழ் language, permission count and logout.
- **Money** — all view models and calculations use integer minor units; conversion to/from the API's
  decimal strings happens only at the request boundary.

## QA checklist — phone and tablet on the same Wi-Fi as the desktop

Do this once on a **phone** and once on a **tablet** with the desktop backend running:

1. **Pairing** — scan the desktop QR, connect, sign in with a PIN. Confirm the header shows the LAN
   address and an online badge. Toggle Wi-Fi off/on: offline banner appears, then recovers.
2. **Tab gating** — sign in as a cashier (no `staff.manage`/`settings.view`): Shift and Settings tabs
   are absent; Orders/Products/Reports work. Sign in as a manager: all tabs appear.
3. **Orders** — filter by status and search by order number/table; pull to refresh; open the detail
   sheet. With `payments.refund`, enter an amount above the paid total and confirm it is rejected;
   enter a valid amount + reason, review, then confirm. Reload the list: the refund is reflected and
   a retry with the same attempt does not double-refund (idempotency key).
4. **Products** — Items shows minor-unit-converted prices; Ingredient stock shows quantities and low
   stock badges; Barcode lookup resolves a known variant SKU (type and scan), and an unknown SKU
   shows a friendly empty state. Verify camera permission prompt on first scan.
5. **Reports** — Today's sales, top items and shift summary render with bars; rotate the tablet and
   confirm cards reflow and nothing overlaps; values match the desktop reports for the same day.
6. **Shift** — open a shift with a cash float; close with an exact count (variance `0`), a surplus,
   and a shortfall — each shows the correct signed minor-unit value. Confirm a role without
   `staff.manage` cannot open/close.
7. **Settings** — Check connection while online and after blocking port 3000 in the firewall;
   switch Light/Dark/System and EN/தமிழ் and verify all six screens update; Sign out returns to PIN
   login. "Print via desktop" explains that printing is handled by the desktop terminal.
8. **Accessibility/robustness** — all primary actions are at least 48dp; no text overlaps; safe-area
   padding keeps content clear of notches and the tab bar on both devices; no crashes with the
   server stopped (friendly typed errors only).

## Platform notes

- Android 7+ / iOS 16.4+; `userInterfaceStyle: "automatic"` lets System theme follow the OS.
- Runtime theme/language changes are stored in preferences and applied without a restart.
- Push registration is best-effort and never blocks POS flows.
