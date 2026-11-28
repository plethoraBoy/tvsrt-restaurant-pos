# Mobile verification record — 2026-11-29

Commands were run from `apps/mobile` using the local binaries already present in the workspace. No package manager was invoked and no dependency was installed. The Android debug build was run from a short-path copy (`C:\tvspos`) of the same source tree because this Windows host's generated Gradle prefab scripts cannot execute from a path containing spaces; that copy was freshly prebuilt and its stale `.gradle`, `build` and `.cxx` directories were deleted before the build.

## Executed checks

| Check | Command | Result |
| --- | --- | --- |
| TypeScript | `node node_modules/typescript/bin/tsc --noEmit` | PASS, exit 0, no diagnostics |
| ESLint | `node node_modules/eslint/bin/eslint.js . --max-warnings=0` | PASS, exit 0, zero warnings |
| Unit/static checks | `node node_modules/vitest/vitest.mjs run --config tests/vitest.config.ts` | PASS, 34 files / 204 tests |
| Expo Doctor | `node node_modules/expo-doctor/bin/expo-doctor.js` | exit 1, 17/20 checks passed; 3 failures: no lock file, missing peer deps `expo-font` and `expo-linking`, duplicate `expo-constants` / `expo-status-bar` / `expo-font` installations from the current Bun hoist |
| Android prebuild | `NODE_PATH=<workspace>/node_modules/.bun/babel-preset-expo@58.0.27+.../node_modules node node_modules/expo/bin/cli prebuild --platform android --no-install --clean` | PASS, exit 0; generated `android/` and applied `withAndroidBuildFixes`: relative Hermes command, CMake 3.31.6 for app and native libraries, Worklets glob fix. Warning: `Using expo@~58.0.26 instead of recommended expo@~58.1.0.` |
| Android Gradle debug build | `JAVA_HOME=<JDK 17> ANDROID_HOME=<Android SDK> NODE_PATH=<Bun hoist> .\gradlew.bat assembleDebug --no-daemon --no-parallel` from `C:\tvspos\apps\mobile\android` | PASS, `BUILD SUCCESSFUL in 9m 43s`, `674 actionable tasks: 642 executed, 32 up-to-date`, exit 0 |
| Android bundle export | `NODE_PATH=<workspace>/node_modules/.bun/babel-preset-expo@58.0.27+.../node_modules node node_modules/expo/bin/cli export --platform android --output-dir <temp> --clear` | PASS, exit 0; 51 files, 10,755,944 bytes, +1,876 bytes (+0.017%) vs the 10,754,068-byte baseline |
| Production backend health | `GET https://skyview-all-api.onrender.com/health` | PASS, 200 `{"status":"ok"}`; `/api/health` is not a backend route |
| Production login | `POST https://skyview-all-api.onrender.com/api/auth/login` with the existing admin credentials | PASS, 200; response user `admin@pos.com`, role `Super Admin`, access token present |
| Vite loader warning | same Vitest command | Non-fatal warning: `configLoader: 'native'` does not support the ESM TypeScript config; tests still pass. Config intentionally left as `.ts` because removing it breaks Node type resolution for the test suite. |

## Artifacts

- Fresh debug APK: `apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk`, 268,801,956 bytes, timestamp 2026-11-29 03:10:00. It was copied unchanged from the short-path build output.
- Short-path build output: `C:\tvspos\apps\mobile\android\app\build\outputs\apk\debug\app-debug.apk`, 268,801,956 bytes.
- Android bundle export: 51 files under a temporary `mobile-final-post-plugin` export directory; metadata included.

## Blocked checks and environment caveats

- `yarn --version` fails because the root `package.json` pins `bun@1.4.5` and no `yarn.lock` exists. Yarn-only commands requested for tsc, ESLint, Jest, Expo Doctor and Expo export cannot be run in this tree.
- RNTL / Jest component tests are not runnable: `@testing-library/react-native` is not installed, and the package-manager conflict prevents adding it.
- E2E on a real Android device is not runnable from this environment; no device/emulator session was provided.
- Expo Doctor duplicate-dependency and lock-file failures are workspace install-layout issues, not mobile source defects.
- The CMake 3.31.6 pin requires that version on the build host; CI/EAS availability was not verified.
- The short-path requirement is caused by generated prefab command quoting on this Windows host with a spaced workspace path. The committed plugin fixes Hermes and CMake configuration; a CI runner with a space-free checkout avoids the remaining issue.
