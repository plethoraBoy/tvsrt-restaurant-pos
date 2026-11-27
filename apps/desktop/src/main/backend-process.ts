import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { BACKEND_STATUSES, type BackendStatusView } from "../shared/contract";
import { withoutNodeIpcEnv } from "./child-env";

/** Managed local gateway: Next listens on 3000 and proxies `/api` here. */
export const DEFAULT_BACKEND_PORT = 4000;
export const BACKEND_HEALTH_PATH = "/health";
export const DEFAULT_HEALTH_TIMEOUT_MS = 15_000;
export const DEFAULT_POLL_INTERVAL_MS = 250;
/** Runtime secret file name inside Electron's userData folder. */
export const DEFAULT_BACKEND_ENV_NAME = "backend.env";

export type BackendStatus = BackendStatusView;

export interface BackendCommand {
  command: string;
  args: string[];
  cwd: string;
  /** `corepack` is a `.cmd` shim on Windows and needs a shell to be spawned. */
  windowsShell: boolean;
}

export interface BackendSpawnOptions {
  cwd: string;
  env: NodeJS.ProcessEnv;
  stdio: "ignore";
  windowsHide: boolean;
  shell?: boolean;
}

export type SpawnLike = (command: string, args: string[], options: BackendSpawnOptions) => ChildProcess;

export interface HealthResponse {
  ok: boolean;
  status: number;
}

export interface BackendProcessOptions {
  isPackaged: boolean;
  env: NodeJS.ProcessEnv;
  resourcesPath: string;
  /** Repo root for the dev command; defaults to the workspace containing apps/desktop. */
  repoRoot?: string;
  /** Optional userData backend.env; values override inherited env, never logged. */
  envFilePath?: string;
  port?: number;
  healthTimeoutMs?: number;
  pollIntervalMs?: number;
  /** Injected in tests; the default probes the gateway over loopback. */
  fetchHealth?: (url: string) => Promise<HealthResponse>;
  spawnProcess?: SpawnLike;
  onStatus?: (status: BackendStatus) => void;
}

/** Bundled main lives at apps/desktop/dist/main/index.js. */
function defaultRepoRoot(): string {
  return path.resolve(__dirname, "..", "..", "..");
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function defaultFetchHealth(url: string): Promise<HealthResponse> {
  const response = await fetch(url, { signal: AbortSignal.timeout(1000) });
  return { ok: response.ok, status: response.status };
}

export function backendHealthUrl(port: number = DEFAULT_BACKEND_PORT): string {
  return `http://127.0.0.1:${port}${BACKEND_HEALTH_PATH}`;
}

/**
 * Unpackaged builds run the workspace dev script; packaged builds run the
 * bundled gateway copied into `backend-dist` by electron-builder.
 */
export function resolveBackendCommand(options: {
  isPackaged: boolean;
  resourcesPath: string;
  repoRoot?: string;
}): BackendCommand {
  if (options.isPackaged) {
    const cwd = path.join(options.resourcesPath, "backend-dist");
    return {
      command: process.execPath,
      args: [path.join(cwd, "gateway.js")],
      cwd,
      windowsShell: false
    };
  }
  return {
    command: "corepack",
    args: ["yarn", "workspace", "@restaurant-pos/backend", "dev"],
    cwd: options.repoRoot ?? defaultRepoRoot(),
    windowsShell: process.platform === "win32"
  };
}

/** Environment handed to the managed gateway. Secret values are inherited, never logged. */
export function buildBackendEnv(
  env: NodeJS.ProcessEnv,
  port: number = DEFAULT_BACKEND_PORT,
  isPackaged = false
): NodeJS.ProcessEnv {
  const childEnv: NodeJS.ProcessEnv = { ...withoutNodeIpcEnv(env), PORT: String(port), HOSTNAME: "0.0.0.0" };
  if (isPackaged) childEnv.ELECTRON_RUN_AS_NODE = "1";
  return childEnv;
}

/**
 * Locates the optional runtime secret file. `POS_BACKEND_ENV_FILE` may point
 * anywhere (absolute, or relative to userData); otherwise use
 * `<userData>/backend.env`.
 */
export function resolveBackendEnvFilePath(
  env: NodeJS.ProcessEnv,
  userDataPath?: string
): string | undefined {
  const configured = env.POS_BACKEND_ENV_FILE?.trim();
  if (configured) {
    if (path.isAbsolute(configured)) return configured;
    return userDataPath ? path.join(userDataPath, configured) : path.resolve(configured);
  }
  return userDataPath ? path.join(userDataPath, DEFAULT_BACKEND_ENV_NAME) : undefined;
}

/** Small dotenv subset: comments, `export`, quoted values and `\n` escapes. */
export function parseBackendEnvFile(contents: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const rawLine of contents.split(/\r?\n/)) {
    let line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    if (line.startsWith("export ")) line = line.slice("export ".length).trim();
    const separator = line.indexOf("=");
    if (separator <= 0) continue;
    const key = line.slice(0, separator).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    let value = line.slice(separator + 1).trim();
    if (value.length >= 2 && value[0] === value[value.length - 1] && (value[0] === '"' || value[0] === "'")) {
      value = value.slice(1, -1);
      if (rawLine.includes('="')) value = value.replace(/\\n/g, "\n").replace(/\\r/g, "\r");
    }
    values[key] = value;
  }
  return values;
}

/** Missing or unreadable files are silently ignored; dev setups need no file. */
export function readBackendEnvFile(filePath: string | undefined): Record<string, string> {
  if (!filePath) return {};
  try {
    return parseBackendEnvFile(fs.readFileSync(filePath, "utf8"));
  } catch {
    return {};
  }
}

/** Static fields only: this is the sole diagnostic emitted for the child process. */
export function backendLogDetails(
  command: BackendCommand,
  port: number,
  isPackaged: boolean
): Record<string, unknown> {
  return {
    mode: isPackaged ? "bundled" : "dev",
    command: command.command,
    port,
    statuses: BACKEND_STATUSES
  };
}

/**
 * Owns the local backend for the lifetime of the desktop app. It never rejects
 * from `start()` — a failed gateway degrades the mobile LAN feature only, it
 * must not prevent the POS window from opening.
 */
export class BackendProcess {
  private statusValue: BackendStatus = "stopped";
  private child: ChildProcess | undefined;
  private startPromise: Promise<void> | undefined;
  private generation = 0;
  private killTimer: NodeJS.Timeout | undefined;

  constructor(private readonly options: BackendProcessOptions) {}

  status(): BackendStatus {
    return this.statusValue;
  }

  private setStatus(next: BackendStatus): void {
    if (next === this.statusValue) return;
    this.statusValue = next;
    this.options.onStatus?.(next);
  }

  async start(): Promise<void> {
    if (this.statusValue === "running") return;
    if (this.startPromise) return this.startPromise;
    // Packaged builds use the deployed API by default and do not spawn a local
    // gateway. Dev builds keep the local gateway; packaged local mode is opt-in
    // via POS_MANAGED_BACKEND=1 (process env or userData backend.env).
    const managed =
      this.options.env.POS_MANAGED_BACKEND === "1" ||
      (!this.options.isPackaged && this.options.env.POS_MANAGED_BACKEND !== "0");
    if (!managed || this.options.env.POS_SKIP_MANAGED_BACKEND === "1") {
      this.setStatus("stopped");
      return;
    }
    this.startPromise = this.doStart().finally(() => {
      this.startPromise = undefined;
    });
    return this.startPromise;
  }

  private async doStart(): Promise<void> {
    const generation = ++this.generation;
    const port = this.options.port ?? DEFAULT_BACKEND_PORT;
    this.setStatus("starting");

    const command = resolveBackendCommand(this.options);
    const env = buildBackendEnv(
      { ...this.options.env, ...readBackendEnvFile(this.options.envFilePath) },
      port,
      this.options.isPackaged
    );
    console.log(`[desktop] backend process ${JSON.stringify(backendLogDetails(command, port, this.options.isPackaged))}`);

    // `yarn dev` may already own the gateway. Reuse it rather than fighting for
    // the port; in that case we do not own (and must not kill) the child.
    if (await this.isHealthy(port)) {
      if (generation === this.generation) this.setStatus("running");
      return;
    }

    if (this.options.isPackaged && !fs.existsSync(command.args[0] ?? "")) {
      // The installer is missing its bundled backend assets.
      if (generation === this.generation) this.setStatus("failed");
      return;
    }

    const spawnProcess = this.options.spawnProcess ?? (spawn as SpawnLike);
    try {
      this.child = spawnProcess(command.command, command.args, {
        cwd: command.cwd,
        env,
        stdio: "ignore",
        windowsHide: true,
        ...(command.windowsShell ? { shell: true } : {})
      });
      this.child.once("error", () => {
        if (generation === this.generation) this.setStatus("failed");
      });
      this.child.once("exit", () => {
        if (generation === this.generation && this.statusValue !== "stopped") this.setStatus("failed");
      });
    } catch {
      if (generation === this.generation) this.setStatus("failed");
      return;
    }

    if (await this.waitForHealth(port, generation)) {
      if (generation === this.generation) this.setStatus("running");
      return;
    }
    if (generation === this.generation) {
      this.setStatus("failed");
      this.stopChild();
    }
  }

  private async isHealthy(port: number): Promise<boolean> {
    const fetchHealth = this.options.fetchHealth ?? defaultFetchHealth;
    try {
      const response = await fetchHealth(backendHealthUrl(port));
      return response.ok && response.status < 500;
    } catch {
      return false;
    }
  }

  private async waitForHealth(port: number, generation: number): Promise<boolean> {
    const deadline = Date.now() + (this.options.healthTimeoutMs ?? DEFAULT_HEALTH_TIMEOUT_MS);
    while (Date.now() < deadline) {
      if (generation !== this.generation) return false;
      if (await this.isHealthy(port)) return true;
      await delay(this.options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS);
    }
    return false;
  }

  /** Called by `dispose()` on before-quit. Safe to call more than once. */
  stop(): void {
    this.generation += 1;
    if (this.killTimer) {
      clearTimeout(this.killTimer);
      this.killTimer = undefined;
    }
    this.stopChild();
    this.setStatus("stopped");
  }

  private stopChild(): void {
    const child = this.child;
    this.child = undefined;
    if (!child || child.exitCode !== null || child.killed) return;

    // `yarn dev` spawns tsx grandchildren; kill the whole tree on Windows.
    if (process.platform === "win32" && child.pid) {
      const result = spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
        stdio: "ignore",
        windowsHide: true
      });
      if (result.status === 0) return;
    }
    child.kill("SIGTERM");
    this.killTimer = setTimeout(() => {
      if (child.exitCode === null) child.kill("SIGKILL");
    }, 1500);
    this.killTimer.unref?.();
  }
}
