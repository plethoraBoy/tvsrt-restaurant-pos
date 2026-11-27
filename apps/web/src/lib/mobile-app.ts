/**
 * Public download location for the Android POS app.
 *
 * The build script (`yarn build:apk`) copies the signed APK to
 * `apps/web/public/downloads/skyview-pos.apk`, which is served at this path.
 * Override with NEXT_PUBLIC_MOBILE_APK_URL when hosting the APK elsewhere
 * (for example a CDN or an external download service).
 */
export const MOBILE_APK_URL =
  process.env.NEXT_PUBLIC_MOBILE_APK_URL?.trim() || "/downloads/skyview-pos.apk";

/** Resolve a relative APK path against the current origin for QR codes and sharing. */
export function absoluteApkUrl(configuredUrl: string, origin: string): string {
  if (/^https?:\/\//i.test(configuredUrl)) return configuredUrl;
  return new URL(configuredUrl, origin).toString();
}
