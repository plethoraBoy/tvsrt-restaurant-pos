# Build and release

Commands below assume Yarn 4.18.1 is active via Corepack (`corepack enable` and
`corepack prepare yarn@4.18.1 --activate`). Run them from `restaurant-pos/`.

## Web + backend

```bash
yarn build
yarn workspace @restaurant-pos/backend start   # http://localhost:4000
yarn workspace @restaurant-pos/web start       # http://localhost:3000
```

The web build emits Next.js standalone output at:

```text
apps/web/.next/standalone/apps/web/server.js
```

`scripts/prepare-standalone.mjs` runs after `next build` and copies `.next/static` and `public` into
that nested project. The web `start` script invokes the prepared server directly, so the backend must
be running for login, dashboard, and other API-backed screens.

Swagger is available at `http://localhost:4000/docs`; `/health` is deliberately outside the `/api`
global prefix. The default backend `start` script launches the Express gateway, which mounts the full
Nest domain API and shares one Socket.IO server.

The backend build also copies `backend/assets/fonts` into `dist/assets`. These bundled Noto Sans Tamil
fonts are licensed under the SIL Open Font License (see `backend/assets/fonts/OFL.txt`) and are used
only when a receipt contains Tamil text.

## Shared packages

All shared packages expose TypeScript source through workspace exports and are typechecked with:

```bash
yarn typecheck
```

The Next.js app includes the POS workspace packages in `transpilePackages` until they are compiled to
distributable JavaScript. Mobile and desktop resolve the same packages through workspace exports.

## Desktop

```bash
yarn workspace @restaurant-pos/desktop build:win        # NSIS installer (Windows)
yarn workspace @restaurant-pos/desktop build:mac        # dmg/zip (run on macOS)
yarn workspace @restaurant-pos/desktop build:linux      # AppImage/deb (run on Linux)
yarn workspace @restaurant-pos/desktop build:unpacked   # unpacked smoke-test build
```

Installers and unpacked output are written to `apps/desktop/dist-installers/`. Before packaging,
`prepare-web.mjs` copies the web standalone server plus static/public assets into
`apps/desktop/resources/web/`.

`scripts/build-installer.mjs` sets a default update feed URL of `http://localhost:4000/updates` so
local builds do not fail on an undefined macro. Release builds should override it:

```bash
POS_UPDATE_URL=https://updates.example.com/ yarn workspace @restaurant-pos/desktop build:win
```

Verified on Windows: NSIS x64, arm64, and combined installers were produced, and the packaged web
resources were inspected. macOS/Linux installers and a packaged-app runtime smoke test remain pending.

## Mobile

```bash
yarn workspace @restaurant-pos/mobile build              # expo export --platform android
yarn workspace @restaurant-pos/mobile start              # Expo dev server
yarn workspace @restaurant-pos/mobile android
yarn workspace @restaurant-pos/mobile ios
```

A locally signed release APK can be built without an Expo account when the Android SDK and a JDK are
available. The SDK's bundled JDK is detected automatically, and `ANDROID_HOME` must point to the SDK.
The native project is created once with `expo prebuild --platform android`; the signing keystore is
generated under `apps/mobile/android/app/` and is git-ignored.

```bash
yarn workspace @restaurant-pos/mobile exec expo prebuild --platform android --clean
yarn build:apk
```

The build script applies release size settings to the generated Gradle project on every run
(resource shrinking, Hermes, R8, PNG crunching, explicit ABI list) because the `android/` directory
is git-ignored. The default APK is universal. To build a smaller device-specific APK, set
`MOBILE_APK_ARCHS`, for example `MOBILE_APK_ARCHS='armeabi-v7a,arm64-v8a' yarn build:apk`. Do not
publish a device-specific APK as the generic web download. `yarn build:aab` produces an AAB for
stores, and R8 `mapping.txt` is retained under `apps/mobile/dist-apk/`. See
`documentation/APK_SIZE_BASELINE.md` for the measured baseline and exact commands.

The signed APK is copied to `apps/mobile/dist-apk/Restaurant-POS-<version>.apk` and published for
download by the POS web app at `apps/web/public/downloads/skyview-pos.apk`. The Administration →
Mobile App screen shows a QR code, direct link and share action for that file. That page calls
`/api/mobile/config` to detect the active private LAN/Ethernet address and reachable backend every
15 seconds and on refresh/focus/online events, so you can open it via `localhost:3000` or
`http://<PC-IP>:3000/en/admin/mobile`; the QR and link use the phone-reachable address either way.

The APK discovers the backend automatically on the phone's current network: it checks the last
working address, then `EXPO_PUBLIC_API_BASE_URL` (when set), then scans the local subnet for a
backend responding to `GET /health` with `{ "status": "ok" }`. When WiFi or Ethernet changes, the
app repeats discovery and switches the shared API client, so web, desktop and mobile continue to use
the same backend/database without rebuilding. HTTP cleartext traffic is enabled for local LAN
discovery. Keep the backend running with Windows Firewall allowing inbound TCP 4000.

If the APK is hosted elsewhere, set `NEXT_PUBLIC_MOBILE_APK_URL` for the web app to an absolute URL
(e.g. `https://downloads.example.com/skyview-pos.apk`) and the QR code, link and share action will
use it instead.

On Windows the build script detects long checkout paths and automatically re-runs Gradle from a
temporary same-volume short-path tree made with hard links, with Node's symlink-preserving resolution
enabled. This avoids CMake/Ninja's `manifest 'build.ninja' still dirty after 100 tries` failure caused
by native object paths exceeding the classic Windows path limit. The script also injects the
matching CMake `buildStagingDirectory` override into the generated `android/app/build.gradle`, so a
fresh `expo prebuild` does not lose the fix. The temporary tree is removed after the build, and the
signed APK is copied back to `apps/mobile/dist-apk/`.

EAS builds require an Expo account:

```bash
yarn workspace @restaurant-pos/mobile build:development
yarn workspace @restaurant-pos/mobile build:preview
yarn workspace @restaurant-pos/mobile build:production
```

Verified: `typecheck`, `lint`, `doctor` (20/20), locale audit, Android `expo export`, and local signed
APK assembly. Device/simulator runtime tests are not yet verified.

## Tests

```bash
yarn test
POS_E2E_BASE_URL=http://127.0.0.1:4000 yarn test:workflow
yarn typecheck
```

The workflow test is skipped when `POS_E2E_BASE_URL` is not set. Start the backend before running it.

## Release checklist

- [ ] All checked items in `DEVELOPMENT_CHECKLIST.md` are verified on the target platform.
- [ ] `yarn test`, `yarn typecheck`, `yarn build`, and `yarn i18n:audit` pass from `restaurant-pos/`.
- [ ] `AUDIT_LEVEL=high yarn security:audit` passes or findings are explicitly accepted.
- [ ] `POS_E2E_BASE_URL=<live-api> yarn test:workflow` passes.
- [ ] PostgreSQL migrations and a clean demo seed are verified.
- [ ] Secrets come from a secrets manager, not committed `.env` files.
- [ ] Database backups and restore are verified.
- [ ] Mobile EAS artifacts and device smoke tests pass.
- [ ] macOS/Linux desktop installers and packaged-app smoke tests pass.
- [ ] Existing website build still passes from the repository root.
