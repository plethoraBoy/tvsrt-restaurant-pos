import os from "node:os";

export interface MobileNetworkConfig {
  apkUrl: string;
  lanOrigin: string;
  addresses: string[];
  backendUrl: string | null;
  backendOrigin: string | null;
  backendReady: boolean;
  detectedAt: string;
}

const DEFAULT_BACKEND_PORT = 4000;
const PROBE_TIMEOUT_MS = 1200;

function isPrivateIpv4(address: string): boolean {
  return (
    /^10\./.test(address) ||
    /^192\.168\./.test(address) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(address)
  );
}

/** Private, non-loopback IPv4 addresses of this machine, including Ethernet adapters. */
export function lanIPv4Addresses(): string[] {
  const addresses = new Set<string>();
  for (const infos of Object.values(os.networkInterfaces())) {
    for (const info of infos ?? []) {
      if (info.family !== "IPv4" || info.internal) continue;
      if (isPrivateIpv4(info.address)) addresses.add(info.address);
    }
  }
  return [...addresses];
}

function originFromConfiguredUrl(value: string | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  try {
    return new URL(trimmed).origin;
  } catch {
    return null;
  }
}

function urlFor(ip: string, port: string): string {
  const normalizedPort = port === "80" ? "" : `:${port}`;
  return `http://${ip}${normalizedPort}`;
}

function backendBaseFromOrigin(origin: string): string {
  return `${origin.replace(/\/$/, "")}/api`;
}

async function backendIsHealthy(origin: string): Promise<boolean> {
  try {
    const response = await fetch(`${origin.replace(/\/$/, "")}/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
    if (!response.ok) return false;
    const payload = (await response.json().catch(() => null)) as { status?: unknown } | null;
    return payload?.status === "ok";
  } catch {
    return false;
  }
}

/**
 * Resolve a phone-reachable web origin and backend origin.
 *
 * The web page may be opened as `localhost:3000`, but a phone needs the LAN
 * address of this machine. Probing every private adapter keeps the QR code and
 * download link correct when Wi-Fi/Ethernet changes or the backend IP moves.
 */
export async function resolveMobileNetwork(
  request: Request,
  apkUrlFor: (origin: string) => string,
): Promise<MobileNetworkConfig> {
  const requestUrl = new URL(request.url);
  const addresses = lanIPv4Addresses();

  const forwardedHost = request.headers.get("x-forwarded-host");
  const host = (forwardedHost ?? requestUrl.host).split(",")[0].trim();
  const protocol = request.headers.get("x-forwarded-proto") ?? requestUrl.protocol.replace(":", "");
  const requestPort = requestUrl.port || (protocol === "https" ? "443" : "80");

  const hostIp = host.replace(/:\d+$/, "");
  const hostIsPrivate = isPrivateIpv4(hostIp);
  let lanOrigin = hostIsPrivate
    ? `${protocol}://${host}`
    : addresses.length > 0
      ? urlFor(addresses[0], requestPort)
      : `${protocol}://${host}`;

  const configured = originFromConfiguredUrl(
    process.env.MOBILE_BACKEND_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL,
  );
  const backendCandidates: string[] = [];
  const addCandidate = (origin: string | null) => {
    if (!origin) return;
    const normalized = origin.replace(/\/$/, "");
    if (!backendCandidates.includes(normalized)) backendCandidates.push(normalized);
  };

  addCandidate(configured);
  for (const address of addresses) {
    addCandidate(urlFor(address, String(DEFAULT_BACKEND_PORT)));
  }
  if (hostIsPrivate) addCandidate(urlFor(hostIp, String(DEFAULT_BACKEND_PORT)));
  addCandidate(`http://localhost:${DEFAULT_BACKEND_PORT}`);

  const results = await Promise.all(
    backendCandidates.map(async (origin) => ({ origin, ok: await backendIsHealthy(origin) })),
  );

  // Prefer a LAN address the phone can actually reach over loopback.
  const reachable = results
    .filter((result) => result.ok)
    .sort((left, right) => {
      const leftPrivate = isPrivateIpv4(new URL(left.origin).hostname) ? 0 : 1;
      const rightPrivate = isPrivateIpv4(new URL(right.origin).hostname) ? 0 : 1;
      return leftPrivate - rightPrivate;
    })[0];

  // If the reachable backend is on one of this machine's adapters, use that
  // adapter for the web link too. This avoids picking a virtual adapter when
  // the PC has VMware/Hyper-V/Docker networks alongside Ethernet.
  const backendHost = reachable ? new URL(reachable.origin).hostname : null;
  if (!hostIsPrivate && backendHost && addresses.includes(backendHost)) {
    lanOrigin =
      protocol === "https"
        ? `https://${backendHost}`
        : urlFor(backendHost, requestPort);
  }

  return {
    apkUrl: apkUrlFor(lanOrigin),
    lanOrigin,
    addresses,
    backendUrl: reachable ? backendBaseFromOrigin(reachable.origin) : null,
    backendOrigin: reachable?.origin ?? null,
    backendReady: Boolean(reachable),
    detectedAt: new Date().toISOString(),
  };
}
