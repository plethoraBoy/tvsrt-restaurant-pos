# Skyview POS — Tauri 2 migration checklist

Status values: **done**, **partial**, **blocked**, **not started**. Verification columns are separate on purpose: a successful build is not a runtime or hardware verification.

| Phase | Status | Build verified | Runtime verified | Hardware verified |
|---|---|---|---|---|
| 1. Repository and dependency audit | done | n/a | n/a | n/a |
| 2. Architecture and mapping | done | n/a | n/a | n/a |
| 3. Shared React frontend consolidation | done | yes (Vite production build) | yes (desktop WebView2 login screen) | n/a |
| 4. Tauri 2 desktop migration | done | yes (NSIS installer) | yes (process, SQLite, accessibility tree) | no |
| 5. Tauri 2 Android migration | partial | yes (debug APK + release AAB) | yes (Android Studio AVD, installed APK, login form exercised) | no |
| 6. Rust native core + offline database | done | yes (release build) | yes (desktop process creates SQLite) | n/a |
| 7. POS hardware and printing | partial | yes (Rust tests) | no physical device | no |
| 8. Backend and database integration | partial | yes | yes (gateway smoke checks; both clients connected to `localhost:8000`) | n/a |
| 9. Security and performance | partial | yes | partial | n/a |
| 10. Regression tests and packaging | partial | yes | partial | no |

## Blocked items

- Signed release APK/AAB: no upload keystore or signing credentials were provided. The generated release AAB is **unsigned** (`jarsigner -verify` reports `jar is unsigned`).
- Android on-device runtime was verified on an Android Studio AVD (`Medium_Phone_API_37.0`), not on physical hardware.
- Physical receipt/KOT printer, cash drawer, barcode scanner, Bluetooth and USB printer verification: no hardware available. LAN ESC/POS transport is implemented and unit tested against a local TCP stub only.
- Camera barcode scanning and QR pairing, push notifications and Android background sync are not ported from the Expo app.
- Auto-updater: no release feed/endpoint is configured; the bridge reports `disabled` instead of simulating an update.
- Complete page-by-page UI CRUD click-through is not finished. The seeded `admin@pos.com` / `password123` credentials do not match the stored bcrypt hashes in the live Supabase database, and no valid UI credentials were supplied.

## Not removed yet

`apps/desktop` (Electron) and `apps/mobile` (Expo/React Native) remain in the repository as reference implementations. They are not part of `apps/web` / `apps/tauri` build scripts and are not shipped. They were not deleted because the camera, push, pairing and role-scoped mobile screens are not yet ported; deleting them now would lose working functionality.
