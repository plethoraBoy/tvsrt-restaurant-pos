/**
 * Connectivity detection for the web app.
 *
 * `navigator.onLine` alone is not trustworthy (it can be true behind a captive
 * portal or a dead upstream), so it is combined with a cheap reachability
 * probe against the existing backend health route through the app's `/api`
 * rewrite. This module has no import-time side effects and is SSR-safe.
 */
export type Connectivity = "online" | "offline";

const HEALTH_URL = "/api/health";
const PROBE_TIMEOUT_MS = 3_000;
const PROBE_TTL_MS = 10_000;

type ProbeResult = { at: number; ok: boolean };

let inFlight: Promise<boolean> | null = null;
let lastResult: ProbeResult | null = null;

/** Synchronous interface check only. Use `isBackendReachable` for real state. */
export function hasNetworkInterface(): boolean {
  if (typeof navigator === "undefined") return true;
  return navigator.onLine !== false;
}

/**
 * Single-flight, TTL-cached reachability check. Force bypasses the TTL but
 * still coalesces concurrent callers.
 */
export function isBackendReachable(force = false): Promise<boolean> {
  if (!hasNetworkInterface()) return Promise.resolve(false);

  const now = Date.now();
  if (!force && lastResult && now - lastResult.at < PROBE_TTL_MS) {
    return Promise.resolve(lastResult.ok);
  }
  if (inFlight) return inFlight;

  inFlight = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
    try {
      const response = await fetch(HEALTH_URL, {
        method: "HEAD",
        signal: controller.signal,
        cache: "no-store",
      });
      return response.ok;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  })()
    .then((ok) => {
      lastResult = { at: Date.now(), ok };
      return ok;
    })
    .finally(() => {
      inFlight = null;
    });

  return inFlight;
}

export async function getConnectivity(): Promise<Connectivity> {
  return (await isBackendReachable()) ? "online" : "offline";
}

/** Subscribe to browser connectivity changes. Returns an unsubscribe function. */
export function subscribeToConnectivity(listener: (state: Connectivity) => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const handle = () => {
    void getConnectivity().then(listener);
  };
  window.addEventListener("online", handle);
  window.addEventListener("offline", handle);
  document.addEventListener("visibilitychange", handle);
  return () => {
    window.removeEventListener("online", handle);
    window.removeEventListener("offline", handle);
    document.removeEventListener("visibilitychange", handle);
  };
}

/** Test-only helper; production code never clears the cache manually. */
export function resetConnectivityProbe(): void {
  lastResult = null;
  inFlight = null;
}
