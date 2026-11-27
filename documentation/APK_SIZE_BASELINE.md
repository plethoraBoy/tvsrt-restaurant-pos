# Android APK size baseline

## Baseline artifact

Measured before optimization work in this session:

| Field | Value |
| --- | --- |
| File | `apps/web/public/downloads/skyview-pos.apk` |
| Bytes | `102,519,025` |
| MiB / MB | `97.77 MiB` / `102.52 MB` |
| SHA-256 | `4D117D9E0ED3EE21FBC557ACC7AD91FEE9ED061BA27A54DC3CEF82FDA5E6F60B` |
| Package | `com.skyview.pos.mobile` |
| Version | `1.0.0` (`versionCode=1`) |
| ABIs | `armeabi-v7a`, `arm64-v8a`, `x86`, `x86_64` |
| Signing | APK Signature Scheme v2 verified; v1 not used |

`aapt dump badging` confirmed `minSdkVersion=24` and `targetSdkVersion=36`.
`apksigner verify --verbose` reported `Verifies`.

### Composition from APK zip entries

| Group | Bytes | Share |
| --- | ---: | ---: |
| `lib/x86` | 25,001,900 | 24.4% |
| `lib/x86_64` | 24,440,960 | 23.8% |
| `lib/arm64-v8a` | 23,866,024 | 23.3% |
| `lib/armeabi-v7a` | 16,421,300 | 16.0% |
| Other DEX/resources | 4,606,156 | 4.5% |
| Assets | 4,496,688 | 4.4% |
| Resources | 2,634,544 | 2.6% |
| `META-INF` | 12,423 | <0.1% |

Native libraries account for `89,730,184` bytes (`87.5%`). The x86 ABIs alone account for `49,442,860` bytes (`48.2%`).

`assets/index.android.bundle` is a `4,493,540`-byte Hermes bytecode bundle stored uncompressed. No JSC library is present.

## Configuration already present at baseline

- Hermes: enabled (`hermesEnabled=true`).
- R8/minify: enabled (`android.enableMinifyInReleaseBuilds=true`).
- PNG crunching: enabled (`android.enablePngCrunchInReleaseBuilds=true`).
- Uncompressed/aligned native libraries (`expo.useLegacyPackaging=false`).
- Animated WebP disabled (`expo.webp.animated=false`).
- Baseline profile present but tiny (`assets/dexopt/baseline.prof`, `baseline.profm`).

## Changes made after baseline

`apps/mobile/scripts/build-apk.mjs` now applies these settings to the generated
Android project on every build, so they survive `expo prebuild --clean`:

- `android.enableShrinkResourcesInReleaseBuilds=true`
- explicit `reactNativeArchitectures` from `MOBILE_APK_ARCHS`
- explicit Hermes, minify, PNG crunch, bundle-compression, packaging, and animated-WebP properties
- R8 `mapping.txt` copied into `apps/mobile/dist-apk/`
- `--aab` builds an AAB instead of an APK

The default public APK remains universal (`armeabi-v7a,arm64-v8a,x86,x86_64`)
so emulators and x86 tablets are not broken by a device-specific download.

## Build commands

```powershell
Set-Location 'F:\freelance projects\freelance projects\Restaurant\tsvrt-web\restaurant-pos'
$env:ANDROID_HOME = 'C:\Users\Admin\AppData\Local\Android\Sdk'
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME

# Universal APK, published to apps/web/public/downloads/skyview-pos.apk
yarn build:apk

# ARM-only APK for enrolled devices (smaller; do not publish as the generic download)
$env:MOBILE_APK_ARCHS = 'armeabi-v7a,arm64-v8a'
yarn build:apk

# Universal AAB for stores
Remove-Item Env:MOBILE_APK_ARCHS -ErrorAction SilentlyContinue
yarn build:aab
```

Fresh native project before a build:

```powershell
yarn workspace @restaurant-pos/mobile exec expo prebuild --platform android --clean
```

## Measurement procedure

```powershell
$apk = 'apps\mobile\dist-apk\Restaurant-POS-1.0.0.apk'
Get-Item $apk | Select-Object FullName, Length, LastWriteTime
Get-FileHash $apk -Algorithm SHA256

$aapt = "$env:ANDROID_HOME\build-tools\36.0.0\aapt.exe"
& $aapt dump badging $apk | Select-String 'package:|native-code:|sdkVersion:'

& "$env:ANDROID_HOME\build-tools\36.0.0\apksigner.bat" verify --verbose $apk
```
