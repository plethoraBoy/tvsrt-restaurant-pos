import { spawn, type ChildProcess } from "node:child_process";
import { resolveLocale, translate, type Locale } from "@restaurant-pos/shared";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { StartupConfig } from "../shared/contract";
import { withoutNodeIpcEnv } from "./child-env";

export interface WebAppResolution {
  url: string;
  allowedOrigins: string[];
  allowedFilePrefix?: string;
  dispose(): void;
}

export interface WebAppLoaderOptions {
  isPackaged: boolean;
  config: StartupConfig;
  resourcesPath: string;
  env: NodeJS.ProcessEnv;
  /** Live locale from the renderer, used for startup errors after a language switch. */
  locale?: () => Locale;
  /** Override for tests and diagnostics; production uses the 8s default below. */
  webStartupTimeoutMs?: number;
  /** Override for tests; production uses `os.networkInterfaces()`. */
  networkInterfaces?: () => LanNetworkInterfaces;
}

function originOf(value: string): string | undefined {
  try {
    return new URL(value).origin;
  } catch {
    return undefined;
  }
}

function isLoopback(value: string): boolean {
  try {
    const url = new URL(value);
    return ["localhost", "127.0.0.1", "::1", "[::1]"].includes(url.hostname);
  } catch {
    return false;
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Bundled web server listens on every interface so phones on the LAN can reach `/api`. */
export const DEFAULT_WEB_PORT = 3000;

/** Structured subset of `os.networkInterfaces()` so selection stays testable. */
export interface LanNetworkInterface {
  address: string;
  internal: boolean;
  family: string | number;
}

export type LanNetworkInterfaces = Record<string, LanNetworkInterface[] | undefined>;

export interface LanAddress {
  ip: string;
  interfaceName: string;
}

export interface LanInfo {
  url: string;
  ip: string;
  port: number;
  pairingToken: string;
  status: "running" | "no-lan";
  interfaceName: string;
  backendMode?: "prod" | "local";
}

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** 0 = 192.168/16, 1 = 10/8, 2 = 172.16-31/12; everything else is not a LAN. */
function privateIpv4Rank(address: string): number | undefined {
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return undefined;
  }
  const [first, second] = parts;
  if (first === 192 && second === 168) return 0;
  if (first === 10) return 1;
  if (first === 172 && second !== undefined && second >= 16 && second <= 31) return 2;
  return undefined;
}

/**
 * Deterministically picks one private LAN IPv4. Internal/loopback, IPv6,
 * link-local (169.254) and public addresses are ignored; ties break by
 * interface name and then address so results do not depend on enumeration order.
 */
export function selectLanAddress(interfaces: LanNetworkInterfaces): LanAddress | undefined {
  const candidates: Array<LanAddress & { rank: number }> = [];
  for (const interfaceName of Object.keys(interfaces).sort(compareStrings)) {
    for (const entry of interfaces[interfaceName] ?? []) {
      if (entry.internal || (entry.family !== "IPv4" && entry.family !== 4)) continue;
      const rank = privateIpv4Rank(entry.address);
      if (rank === undefined) continue;
      candidates.push({ ip: entry.address, interfaceName, rank });
    }
  }
  candidates.sort(
    (a, b) => a.rank - b.rank || compareStrings(a.interfaceName, b.interfaceName) || compareStrings(a.ip, b.ip)
  );
  const selected = candidates[0];
  return selected ? { ip: selected.ip, interfaceName: selected.interfaceName } : undefined;
}

/** POS_DESKTOP_WEB_PORT overrides the default; out-of-range values fall back. */
export function resolveWebPort(env: NodeJS.ProcessEnv): number {
  const configured = Number(env.POS_DESKTOP_WEB_PORT);
  return Number.isInteger(configured) && configured >= 1024 && configured <= 65535 ? configured : DEFAULT_WEB_PORT;
}

/** Environment handed to the bundled Next standalone server. */
export function buildWebServerEnv(env: NodeJS.ProcessEnv, apiBaseUrl: string, port: number): NodeJS.ProcessEnv {
  // The bundled Next server rewrites /api and /api/health through BACKEND_ORIGIN.
  const backendOrigin = apiBaseUrl.replace(/\/api\/?$/, "");
  return {
    ...withoutNodeIpcEnv(env),
    ELECTRON_RUN_AS_NODE: "1",
    HOSTNAME: "0.0.0.0",
    PORT: String(port),
    POS_API_BASE_URL: apiBaseUrl,
    BACKEND_ORIGIN: env.BACKEND_ORIGIN ?? backendOrigin
  };
}

function portFromUrl(value: string): number {
  try {
    const url = new URL(value);
    if (url.port) return Number(url.port);
    return url.protocol === "https:" ? 443 : 80;
  } catch {
    return DEFAULT_WEB_PORT;
  }
}

/** Standalone output is nested under the tracing root in monorepos (for example, apps/web). */
function findStandaloneServer(root: string, maxDepth = 8): string | undefined {
  if (!fs.existsSync(root)) return undefined;

  const queue: Array<{ directory: string; depth: number }> = [{ directory: root, depth: 0 }];
  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) break;

    const candidate = path.join(current.directory, "server.js");
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
    if (current.depth >= maxDepth) continue;

    for (const entry of fs.readdirSync(current.directory, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name === "node_modules" || entry.name === ".git") continue;
      queue.push({ directory: path.join(current.directory, entry.name), depth: current.depth + 1 });
    }
  }

  return undefined;
}

async function waitForHttp(url: string, timeoutMs = 15_000, locale: Locale = "en"): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1000) });
      if (response.status < 500) return;
    } catch {
      // Server may still be starting.
    }
    await delay(250);
  }
  throw new Error(translate(locale, "desktop.web.startupTimeout", { url }));
}

/** Resolves the dev URL or a bundled Next.js standalone/static export. */
export class WebAppLoader {
  constructor(private readonly options: WebAppLoaderOptions) {}

  async resolve(): Promise<WebAppResolution> {
    const locale = resolveLocale(this.options.locale?.() ?? this.options.config.locale);
    if (this.options.config.webUrl) {
      const webUrl = this.options.config.webUrl;
      if (!isLoopback(webUrl)) throw new Error(translate(locale, "desktop.web.loopbackOnly"));
      await waitForHttp(webUrl, 10_000, locale);
      const origin = originOf(webUrl);
      return {
        url: webUrl,
        allowedOrigins: [...(origin ? [origin] : []), ...this.lanOrigins(portFromUrl(webUrl))],
        dispose: () => undefined
      };
    }

    const webRoot = path.join(this.options.resourcesPath, "web");
    const standaloneRoot = path.join(webRoot, "standalone");
    const serverPath =
      findStandaloneServer(standaloneRoot) ??
      (fs.existsSync(path.join(webRoot, "server.js")) ? path.join(webRoot, "server.js") : undefined);

    if (serverPath) {
      const port = resolveWebPort(this.options.env);
      const server = this.startNextServer(serverPath, path.dirname(serverPath), port);
      const url = `http://127.0.0.1:${port}`;
      try {
        await waitForHttp(url, this.options.webStartupTimeoutMs ?? 8_000, locale);
      } catch (error) {
        // Give a freshly spawned child a moment to initialize before killing it.
        // On loaded systems the process can otherwise be terminated before it
        // has written its runtime files, which makes orphan diagnostics flaky.
        await delay(250);
        // Never leave a standalone Next.js process behind when startup fails.
        this.stopServer(server);
        throw error;
      }
      return {
        url,
        allowedOrigins: [`http://127.0.0.1:${port}`, ...this.lanOrigins(port)],
        dispose: () => this.stopServer(server)
      };
    }

    const indexPath = path.join(webRoot, "index.html");
    if (fs.existsSync(indexPath)) {
      const filePrefix = pathToFileURL(`${webRoot}${path.sep}`).toString();
      return {
        url: pathToFileURL(indexPath).toString(),
        allowedOrigins: [],
        allowedFilePrefix: filePrefix,
        dispose: () => undefined
      };
    }

    throw new Error(translate(locale, "desktop.web.notFound"));
  }

  private networkInterfaces(): LanNetworkInterfaces {
    return this.options.networkInterfaces?.() ?? os.networkInterfaces();
  }

  /** Origins the renderer may navigate to; the Electron load URL stays loopback. */
  private lanOrigins(port: number): string[] {
    const lan = selectLanAddress(this.networkInterfaces());
    return lan ? [`http://${lan.ip}:${port}`] : [];
  }

  /** Data shown by the admin mobile-server page; tokens come from env only. */
  getLanInfo(): LanInfo {
    const port = resolveWebPort(this.options.env);
    const pairingToken = typeof this.options.env.POS_PAIRING_TOKEN === "string" ? this.options.env.POS_PAIRING_TOKEN : "";
    const lan = selectLanAddress(this.networkInterfaces());
    const backendMode: "prod" | "local" =
      !this.options.isPackaged || this.options.env.POS_MANAGED_BACKEND === "1" ? "local" : "prod";
    if (!lan) {
      return { url: "", ip: "", port, pairingToken, status: "no-lan", interfaceName: "", backendMode };
    }
    return {
      url: `http://${lan.ip}:${port}`,
      ip: lan.ip,
      port,
      pairingToken,
      status: "running",
      interfaceName: lan.interfaceName,
      backendMode
    };
  }

  private startNextServer(serverPath: string, workingDirectory: string, port: number): ChildProcess {
    return spawn(process.execPath, [serverPath], {
      cwd: workingDirectory,
      env: buildWebServerEnv(process.env, this.options.config.apiBaseUrl, port),
      stdio: "ignore",
      windowsHide: true
    });
  }

  private stopServer(server: ChildProcess | undefined): void {
    if (!server || server.killed || server.exitCode !== null) return;
    server.kill();
  }
}
