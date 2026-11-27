/**
 * Pure backend URL policy shared by startup, discovery and tests.
 *
 * Release builds must not silently fall back to a private-IP HTTP address.
 * Cleartext is only allowed for debug builds, where LAN discovery is useful.
 */

export const UNCONFIGURED_BACKEND_URL = "https://backend-not-configured.invalid/api";

export function isProductionRuntime(devFlag?: boolean): boolean {
  return devFlag !== true;
}

export function trimBackendUrl(value: string): string {
  return value.trim().replace(/\/+$/, "");
}

/** Accept a bare host:port and make sure API clients call the versioned route. */
export function normalizeBackendUrl(value: string): string {
  let url = trimBackendUrl(value);
  if (!/^https?:\/\//i.test(url)) url = `http://${url}`;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    // Leave malformed input untouched so validation can reject it; do not let a
    // broken override crash the boot sequence.
    return url;
  }
  const path = parsed.pathname.replace(/\/+$/, "");
  parsed.pathname = path.endsWith("/api") ? path : `${path}/api`;
  parsed.search = "";
  parsed.hash = "";
  return trimBackendUrl(parsed.toString());
}

export function isSecureBackendUrl(url: string): boolean {
  return /^https:\/\//i.test(trimBackendUrl(url));
}

/**
 * Return a usable backend URL or null when a release build would need
 * cleartext. Debug builds keep the normalized value unchanged.
 */
export function allowedBackendUrl(value: string | null | undefined, production: boolean): string | null {
  if (!value?.trim()) return null;
  const url = normalizeBackendUrl(value);
  if (backendOrigin(url) === null) return null;
  return !production || isSecureBackendUrl(url) ? url : null;
}

/** Drop HTTP candidates in release; keep discovery available in debug. */
export function allowedBackendCandidates(
  candidates: readonly (string | null | undefined)[],
  production: boolean,
): string[] {
  const values = candidates
    .map((candidate) => allowedBackendUrl(candidate, production))
    .filter((candidate): candidate is string => Boolean(candidate));
  return [...new Set(values)];
}

/** Origin comparison ignores path changes but catches host/protocol/port changes. */
export function backendOrigin(url: string): string | null {
  try {
    const parsed = new URL(trimBackendUrl(url));
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.origin.toLowerCase();
  } catch {
    return null;
  }
}

export function isSameBackendOrigin(previous: string, next: string): boolean {
  const a = backendOrigin(previous);
  const b = backendOrigin(next);
  return a !== null && a === b;
}
