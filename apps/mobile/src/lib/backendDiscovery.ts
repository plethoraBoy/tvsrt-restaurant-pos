import Constants from "expo-constants";
import * as Network from "expo-network";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import {
  allowedBackendCandidates,
  allowedBackendUrl,
  isProductionRuntime,
  normalizeBackendUrl,
  trimBackendUrl,
  UNCONFIGURED_BACKEND_URL,
} from "./backendPolicy";
import { reportBootFailure } from "./bootSafety";

const BACKEND_URL_KEY = "skyview_pos_backend_url";
const NETWORK_PREFIX_KEY = "skyview_pos_network_prefix";
const BACKEND_PORT = 4000;
const PROBE_TIMEOUT_MS = 450;
const PROBE_BATCH_SIZE = 32;
const MAX_SCAN_HOSTS = 120;
/** Background discovery is time-boxed so it can never hold the splash screen. */
const DISCOVERY_TIMEOUT_MS = 5000;

const ANDROID_EMULATOR_BACKEND = "http://10.0.2.2:4000/api";
const IOS_SIMULATOR_BACKEND = "http://localhost:4000/api";

/** Kept as a named export for callers that used the old constant. */
export const DEFAULT_LOCAL_BACKEND = ANDROID_EMULATOR_BACKEND;
export { normalizeBackendUrl };

function isProduction(): boolean {
  const devFlag = (globalThis as typeof globalThis & { __DEV__?: boolean }).__DEV__;
  return isProductionRuntime(devFlag);
}

/** Emulator hosts reach the development machine through a special alias. */
function platformBackendCandidates(): string[] {
  if (Platform.OS === "android") return [ANDROID_EMULATOR_BACKEND];
  if (Platform.OS === "ios") return [IOS_SIMULATOR_BACKEND];
  return [];
}

function defaultBackendUrl(): string {
  return Platform.OS === "ios" ? IOS_SIMULATOR_BACKEND : ANDROID_EMULATOR_BACKEND;
}

/** Build-time override, when one is explicitly configured. */
export function configuredBackendUrl(): string | null {
  const raw =
    process.env.EXPO_PUBLIC_API_BASE_URL ??
    (Constants.expoConfig?.extra?.apiBaseUrl as string | undefined);
  return allowedBackendUrl(raw, isProduction());
}

async function readStored(key: string): Promise<string | null> {
  try {
    const value = await SecureStore.getItemAsync(key);
    return value?.trim() ? trimBackendUrl(value) : null;
  } catch (error) {
    reportBootFailure("read backend setting", error);
    return null;
  }
}

async function writeStored(key: string, value: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(key, trimBackendUrl(value));
  } catch (error) {
    reportBootFailure("save backend setting", error);
  }
}

export function getSavedBackendUrl(): Promise<string | null> {
  return readStored(BACKEND_URL_KEY);
}

export async function saveBackendUrl(url: string): Promise<void> {
  if (!allowedBackendUrl(url, isProduction())) return;
  await writeStored(BACKEND_URL_KEY, normalizeBackendUrl(url));
}

function subnetPrefix(ip: string): string | null {
  const parts = ip.split(".");
  if (parts.length !== 4 || parts.some((part) => !/^\d{1,3}$/.test(part))) return null;
  if (parts[0] === "0" || parts[0] === "127" || parts[0] === "169") return null;
  return parts.slice(0, 3).join(".");
}

async function currentSubnetPrefix(): Promise<string | null> {
  try {
    return subnetPrefix(await Network.getIpAddressAsync());
  } catch (error) {
    reportBootFailure("read device network address", error);
    return null;
  }
}

function hostFromBackendUrl(url: string): string | null {
  const match = /^(https?):\/\/([^/:]+)(?::\d+)?/i.exec(url);
  return match?.[2] ?? null;
}

async function probeEndpoint(protocol: string, host: string, port: number): Promise<boolean> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    const response = await fetch(`${protocol}://${host}:${port}/health`, {
      signal: controller.signal,
      cache: "no-store",
    });
    if (!response.ok) return false;
    const payload = (await response.json()) as { status?: string; service?: string };
    return payload?.status === "ok";
  } catch (error) {
    reportBootFailure(`backend health probe ${protocol}://${host}:${port}`, error);
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

async function probeBackendUrl(url: string): Promise<string | null> {
  try {
    const match = /^(https?):\/\/([^/:]+)(?::(\d+))?/i.exec(trimBackendUrl(url));
    if (!match) return null;
    const protocol = match[1];
    const host = match[2];
    const port = match[3] ? Number(match[3]) : protocol === "https" ? 443 : BACKEND_PORT;
    return (await probeEndpoint(protocol ?? "http", host ?? "", port)) ? normalizeBackendUrl(url) : null;
  } catch (error) {
    reportBootFailure("backend probe", error);
    return null;
  }
}

function orderedHosts(ownHost: number): number[] {
  // Router/AP first, then the common static-DHPC range where the POS PC lives,
  // then the rest of the subnet. This keeps discovery fast on restaurant LANs.
  const common = [1, 2, ...Array.from({ length: 21 }, (_, index) => 100 + index)];
  const rest = Array.from({ length: 254 }, (_, index) => index + 1).filter(
    (host) => !common.includes(host) && host !== ownHost,
  );
  return [...new Set([...common.filter((host) => host !== ownHost), ...rest])].slice(
    0,
    MAX_SCAN_HOSTS,
  );
}

async function probeSubnet(prefix: string): Promise<string | null> {
  let ownHost = -1;
  try {
    const ip = await Network.getIpAddressAsync();
    if (subnetPrefix(ip) === prefix) ownHost = Number(ip.split(".")[3]);
  } catch (error) {
    reportBootFailure("read device network address", error);
  }

  const ordered = orderedHosts(ownHost);
  for (let index = 0; index < ordered.length; index += PROBE_BATCH_SIZE) {
    const batch = ordered.slice(index, index + PROBE_BATCH_SIZE);
    const results = await Promise.all(
      batch.map(async (host) => {
        const candidateHost = `${prefix}.${host}`;
        return (await probeEndpoint("http", candidateHost, BACKEND_PORT))
          ? `http://${candidateHost}:${BACKEND_PORT}/api`
          : null;
      }),
    );
    const found = results.find((value): value is string => Boolean(value));
    if (found) return found;
  }
  return null;
}

function withTimeout<T>(work: Promise<T>, fallback: T, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([
    work,
    new Promise<T>((resolve) => {
      timer = setTimeout(() => resolve(fallback), timeoutMs);
    }),
  ]).finally(() => clearTimeout(timer));
}

/** Release builds never start with an HTTP or stale private-IP fallback. */
function releaseFallbackUrl(): string {
  return UNCONFIGURED_BACKEND_URL;
}

/**
 * Synchronous-enough startup URL. This never touches the network, so the sign-in
 * screen can mount immediately on first launch.
 */
export async function resolveInitialBackendUrl(): Promise<string> {
  const saved = allowedBackendUrl(await getSavedBackendUrl(), isProduction());
  return (
    saved ??
    configuredBackendUrl() ??
    (isProduction() ? releaseFallbackUrl() : normalizeBackendUrl(defaultBackendUrl()))
  );
}

/**
 * Find a reachable backend on the active network. A saved URL for this subnet is
 * checked first, then the build override, then (debug only) the local subnet is
 * scanned. The whole operation is time-boxed and is safe to run off the boot path.
 */
export async function discoverBackendUrl(): Promise<string> {
  const production = isProduction();
  if (production) {
    // Release builds use an explicit HTTPS override or a previously saved HTTPS
    // backend. No cleartext probing, no stale private-IP guesses.
    return (
      allowedBackendUrl(await getSavedBackendUrl(), true) ??
      configuredBackendUrl() ??
      releaseFallbackUrl()
    );
  }

  const work = (async () => {
    const currentPrefix = await currentSubnetPrefix();
    const saved = allowedBackendUrl(await getSavedBackendUrl(), false);
    const savedPrefix = await readStored(NETWORK_PREFIX_KEY);
    const savedHostPrefix = subnetPrefix(hostFromBackendUrl(saved ?? "") ?? "");
    const configured = configuredBackendUrl();
    const sameNetworkSaved = Boolean(
      saved && (!savedPrefix || !currentPrefix || savedPrefix === currentPrefix),
    );

    const preferred = allowedBackendCandidates(
      [
        sameNetworkSaved ? saved : null,
        configured,
        ...platformBackendCandidates(),
        saved,
      ],
      false,
    );

    for (const url of preferred) {
      const reachable = await probeBackendUrl(url);
      if (reachable) {
        await saveBackendUrl(reachable);
        await writeStored(
          NETWORK_PREFIX_KEY,
          currentPrefix ?? savedPrefix ?? savedHostPrefix ?? "",
        );
        return reachable;
      }
    }

    for (const prefix of new Set([currentPrefix, savedPrefix, savedHostPrefix].filter(Boolean))) {
      const discovered = await probeSubnet(prefix as string);
      if (discovered) {
        await saveBackendUrl(discovered);
        await writeStored(NETWORK_PREFIX_KEY, prefix as string);
        return discovered;
      }
    }

    return normalizeBackendUrl(configured ?? saved ?? defaultBackendUrl());
  })();

  return withTimeout(work, normalizeBackendUrl(configuredBackendUrl() ?? defaultBackendUrl()), DISCOVERY_TIMEOUT_MS);
}
