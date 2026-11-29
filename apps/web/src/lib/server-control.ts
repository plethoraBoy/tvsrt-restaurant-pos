import { spawn } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync } from "node:fs";
import path from "node:path";

/**
 * Development-only control for the local backend process.
 *
 * These helpers are imported exclusively by Route Handlers under
 * /api/dev/backend/*, never by client components. Starting a local process is
 * intentionally disabled in production builds.
 */

function findWorkspaceRoot(start: string): string {
  let directory = start;
  while (!existsSync(path.join(directory, "backend", "package.json"))) {
    const parent = path.dirname(directory);
    if (parent === directory) return start;
    directory = parent;
  }
  return directory;
}

const workspaceRoot = process.env.WORKSPACE_ROOT ?? findWorkspaceRoot(process.cwd());
// The API is a Rust/Axum crate in the sibling repository, not a Node package.
export const backendDir =
  process.env.BACKEND_DIR ?? path.resolve(workspaceRoot, "../../../tvsrt-backend/rust-backend");
export const backendUrl = process.env.BACKEND_CONTROL_URL ?? "https://skyview-all-api.onrender.com";
export const backendPort = (() => {
  try {
    return new URL(backendUrl).port || "4000";
  } catch {
    return "4000";
  }
})();
export const startCommand = process.env.BACKEND_START_COMMAND ?? "cargo run";
export const logFilePath = path.join(workspaceRoot, "backend", ".logs", "backend-dev.log");

interface ManagedServer {
  pid: number;
  startedAt: string;
  command: string;
}

export interface BackendStatus {
  running: boolean;
  url: string;
  latencyMs: number | null;
  managed: ManagedServer | null;
  logFilePath: string;
  startCommand: string;
  controlEnabled: boolean;
  error?: string;
}

export interface BackendActionResult {
  success: boolean;
  message: string;
  status: "started" | "already-running" | "starting" | "stopped" | "not-managed" | "failed";
  pid?: number;
  statusInfo?: BackendStatus;
}

let managed: ManagedServer | null = null;
let startInFlight: Promise<BackendActionResult> | null = null;

export function isControlEnabled(): boolean {
  return process.env.NODE_ENV !== "production";
}

async function probe(timeoutMs = 2000): Promise<{ ok: boolean; latencyMs: number | null; error?: string }> {
  const started = Date.now();
  try {
    const response = await fetch(`${backendUrl}/health`, {
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    return { ok: response.ok, latencyMs: Date.now() - started };
  } catch (error) {
    return {
      ok: false,
      latencyMs: null,
      error: error instanceof Error ? error.message : "Backend is unreachable",
    };
  }
}

export async function getStatus(): Promise<BackendStatus> {
  const health = await probe();
  return {
    running: health.ok,
    url: backendUrl,
    latencyMs: health.latencyMs,
    managed,
    logFilePath,
    startCommand,
    controlEnabled: isControlEnabled(),
    ...(health.error ? { error: health.error } : {}),
  };
}

export async function startBackend(): Promise<BackendActionResult> {
  if (!isControlEnabled()) {
    return { success: false, message: "Server control is disabled in production.", status: "failed" };
  }
  if (startInFlight) return startInFlight;

  startInFlight = (async () => {
    const health = await probe();
    if (health.ok) {
      return {
        success: true,
        message: "Backend is already running.",
        status: "already-running",
        statusInfo: await getStatus(),
      };
    }

    try {
      mkdirSync(path.dirname(logFilePath), { recursive: true });
      const logFd = openSync(logFilePath, "a");
      const child = spawn(startCommand, {
        cwd: backendDir,
        shell: true,
        detached: true,
        windowsHide: true,
        stdio: ["ignore", logFd, logFd],
        // The Next dev process may carry PORT=3000; never let the backend
        // inherit it and collide with the web server.
        env: { ...process.env, PORT: backendPort },
      });
      closeSync(logFd);
      child.unref();
      child.on("error", () => {
        managed = null;
      });

      managed = {
        pid: child.pid ?? 0,
        startedAt: new Date().toISOString(),
        command: startCommand,
      };

      // Give the process a short window to bind its port before reporting.
      for (let attempt = 0; attempt < 20; attempt += 1) {
        if ((await probe(1000)).ok) {
          return {
            success: true,
            message: "Backend started.",
            status: "started",
            pid: managed.pid,
            statusInfo: await getStatus(),
          };
        }
        await new Promise((resolve) => setTimeout(resolve, 500));
      }

      return {
        success: true,
        message: "Backend is starting. Check the log if it does not come online shortly.",
        status: "starting",
        pid: managed.pid,
        statusInfo: await getStatus(),
      };
    } catch (error) {
      managed = null;
      return {
        success: false,
        message: error instanceof Error ? error.message : "Could not start the backend.",
        status: "failed",
        statusInfo: await getStatus(),
      };
    }
  })();

  try {
    return await startInFlight;
  } finally {
    startInFlight = null;
  }
}

export async function stopBackend(): Promise<BackendActionResult> {
  if (!isControlEnabled()) {
    return { success: false, message: "Server control is disabled in production.", status: "failed" };
  }
  if (!managed?.pid) {
    return { success: false, message: "This server was not started from the admin panel.", status: "not-managed" };
  }

  const pid = managed.pid;
  try {
    if (process.platform === "win32") {
      await new Promise<void>((resolve, reject) => {
        const killer = spawn("taskkill", ["/PID", String(pid), "/T", "/F"], {
          shell: true,
          windowsHide: true,
          stdio: "ignore",
        });
        killer.on("error", reject);
        killer.on("exit", (code) => (code === 0 || code === 1 ? resolve() : reject(new Error(`taskkill exited with ${code}`))));
      });
    } else {
      process.kill(-pid, "SIGTERM");
    }
    managed = null;
    return {
      success: true,
      message: "Backend stopped.",
      status: "stopped",
      statusInfo: await getStatus(),
    };
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : "Could not stop the backend.",
      status: "failed",
      statusInfo: await getStatus(),
    };
  }
}
