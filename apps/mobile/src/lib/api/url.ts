/**
 * Pure LAN URL helpers for mobile POS pairing.
 *
 * A paired desktop backend is reached over the local network. QR codes and
 * manual entry both produce the same canonical form:
 *   http://<ip>:3000/api
 *
 * An explicit port is preserved (`192.168.1.5:4000` stays on 4000) so devices
 * running the backend on a non-default port still work. Hosts that look like
 * LAN addresses are forced to http; real HTTPS hostnames keep their scheme.
 */

export const DEFAULT_LAN_PORT = 3000;
export const API_PATH = "/api";

const SCHEME_RE = /^[a-z][a-z0-9+.-]*:\/\//i;
const IPV4_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

export function isLanHost(host: string): boolean {
  if (!host) return false;
  const lower = host.toLowerCase();
  if (lower === "localhost" || lower.endsWith(".local")) return true;
  const match = IPV4_RE.exec(host);
  if (!match) return false;
  return match.slice(1).every((octet) => {
    const value = Number(octet);
    return value >= 0 && value <= 255;
  });
}

/** Normalize any supported pairing address to a canonical backend API URL. */
export function normalizeLanUrl(input: string): string {
  const raw = input.trim();
  if (!raw) throw new Error("Enter the server address.");

  let value = raw;
  if (SCHEME_RE.test(value)) {
    const scheme = value.slice(0, value.indexOf("://")).toLowerCase();
    if (scheme !== "http" && scheme !== "https") {
      // Deep links such as skyview-pos://pair?url=192.168.1.5&token=... are
      // handled by parsePairingPayload; here we unwrap the common query form.
      try {
        const parsed = new URL(value);
        value = parsed.searchParams.get("url") ?? parsed.searchParams.get("serverUrl") ?? parsed.hostname;
      } catch {
        throw new Error("That pairing address is not valid.");
      }
    }
  } else {
    value = `http://${value}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error("That server address is not valid.");
  }

  const host = parsed.hostname;
  if (!host || /[\s/]/.test(host)) throw new Error("That server address is not valid.");

  const lan = isLanHost(host);
  const scheme = lan ? "http" : parsed.protocol === "https:" ? "https" : "http";
  const port = parsed.port || (scheme === "https" ? "" : String(DEFAULT_LAN_PORT));
  const authority = `${host}${port ? `:${port}` : ""}`;
  return `${scheme}://${authority}${API_PATH}`;
}

export interface PairingPayload {
  serverUrl: string;
  token: string | null;
}

function firstString(record: Record<string, unknown>, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

/**
 * Parse a scanned QR payload. Accepts a bare URL, a JSON object, or a
 * `skyview-pos://pair?...` deep link. The pairing token is optional because
 * POS_PAIRING_TOKEN is optional on the backend.
 */
export function parsePairingPayload(raw: string): PairingPayload {
  const value = raw.trim();
  if (!value) throw new Error("Nothing was scanned.");

  if (value.startsWith("{")) {
    let decoded: unknown;
    try {
      decoded = JSON.parse(value);
    } catch {
      throw new Error("That QR code is not a valid pairing code.");
    }
    if (typeof decoded !== "object" || decoded === null) {
      throw new Error("That QR code is not a valid pairing code.");
    }
    const record = decoded as Record<string, unknown>;
    const address = firstString(record, ["serverUrl", "url", "apiUrl", "host"]);
    if (!address) throw new Error("That QR code has no server address.");
    return {
      serverUrl: normalizeLanUrl(address),
      token: firstString(record, ["pairingToken", "token"]),
    };
  }

  if (SCHEME_RE.test(value) && !/^https?:\/\//i.test(value)) {
    try {
      const parsed = new URL(value);
      const address = parsed.searchParams.get("url") ?? parsed.searchParams.get("serverUrl") ?? parsed.hostname;
      return {
        serverUrl: normalizeLanUrl(address),
        token: parsed.searchParams.get("pairingToken") ?? parsed.searchParams.get("token"),
      };
    } catch (error) {
      if (error instanceof Error && /server address|pairing address/i.test(error.message)) throw error;
      throw new Error("That QR code is not a valid pairing code.");
    }
  }

  return { serverUrl: normalizeLanUrl(value), token: null };
}

/** Human-readable hint shown under the manual entry field. */
export function lanUrlHint(input: string): string {
  try {
    return normalizeLanUrl(input);
  } catch {
    return `http://<ip>:${DEFAULT_LAN_PORT}${API_PATH}`;
  }
}
