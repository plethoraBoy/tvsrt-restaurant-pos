import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ChildProcess } from "node:child_process";
import { describe, expect, it } from "vitest";
import {
  BackendProcess,
  backendHealthUrl,
  backendLogDetails,
  buildBackendEnv,
  parseBackendEnvFile,
  readBackendEnvFile,
  resolveBackendCommand,
  resolveBackendEnvFilePath,
  type BackendSpawnOptions,
  type BackendStatus,
  type HealthResponse
} from "../src/main/backend-process";
import { registerIpcHandlers } from "../src/main/ipc";
import type { DesktopServices } from "../src/main/services";
import { buildWebServerEnv } from "../src/main/web-loader";
import { CHANNELS } from "../src/shared/channels";
import { lanInfoSchema, type IpcResult, type LanInfo } from "../src/shared/contract";
import type { ElectronApi } from "../src/types/electron";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

interface FakeChild {
  pid: number | undefined;
  exitCode: number | null;
  killed: boolean;
  killCalls: string[];
  kill(signal?: string): boolean;
  once(event: string, listener: (...args: unknown[]) => void): void;
}

function fakeChild(pid: number | undefined = undefined): FakeChild {
  return {
    pid,
    exitCode: null,
    killed: false,
    killCalls: [],
    kill(signal = "SIGTERM") {
      this.killCalls.push(signal);
      this.killed = true;
      this.exitCode = signal === "SIGKILL" ? 137 : 143;
      return true;
    },
    once() {
      // Lifecycle events are not needed for these mapping tests.
    }
  };
}

const healthy: HealthResponse = { ok: true, status: 200 };
const unhealthy: HealthResponse = { ok: false, status: 503 };

describe("backend process command and environment mapping", () => {
  it("runs the workspace dev script from the repo root in unpackaged builds", () => {
    const command = resolveBackendCommand({
      isPackaged: false,
      resourcesPath: "/resources",
      repoRoot: "/repo"
    });
    expect(command.command).toBe("corepack");
    expect(command.args).toEqual(["yarn", "workspace", "@restaurant-pos/backend", "dev"]);
    expect(command.cwd).toBe("/repo");
    expect(command.windowsShell).toBe(process.platform === "win32");

    const details = JSON.stringify(backendLogDetails(command, 4000, false));
    expect(details).toContain("corepack");
    expect(details).toContain("4000");
  });

  it("runs the bundled gateway from backend-dist in packaged builds", () => {
    const command = resolveBackendCommand({
      isPackaged: true,
      resourcesPath: "/resources",
      repoRoot: "/repo"
    });
    expect(command.command).toBe(process.execPath);
    expect(command.args).toEqual([path.join("/resources", "backend-dist", "gateway.js")]);
    expect(command.cwd).toBe(path.join("/resources", "backend-dist"));
  });

  it("forces port 4000 and a wildcard bind without leaking secrets to logs", () => {
    const env = buildBackendEnv(
      { PATH: "/bin", POS_PAIRING_TOKEN: "pairing-token", DATABASE_URL: "postgres://user:secret@db/app" },
      4000,
      false
    );
    expect(env.PORT).toBe("4000");
    expect(env.HOSTNAME).toBe("0.0.0.0");
    expect(env.POS_PAIRING_TOKEN).toBe("pairing-token");
    expect(env.DATABASE_URL).toBe("postgres://user:secret@db/app");
    expect(env.ELECTRON_RUN_AS_NODE).toBeUndefined();

    const command = resolveBackendCommand({ isPackaged: false, resourcesPath: "/resources", repoRoot: "/repo" });
    const details = JSON.stringify(backendLogDetails(command, 4000, false));
    expect(details).not.toContain("DATABASE_URL");
    expect(details).not.toContain("secret");
    expect(details).not.toContain("pairing-token");
    expect(backendHealthUrl()).toBe("http://127.0.0.1:4000/health");
  });

  it("runs the bundled gateway as Node via ELECTRON_RUN_AS_NODE", () => {
    const env = buildBackendEnv({ PATH: "/bin" }, 4000, true);
    expect(env.ELECTRON_RUN_AS_NODE).toBe("1");
    expect(env.PORT).toBe("4000");
    expect(env.HOSTNAME).toBe("0.0.0.0");
  });
});

describe("backend process status mapping", () => {
  it("moves starting -> running when the health probe succeeds", async () => {
    const child = fakeChild();
    const statuses: BackendStatus[] = [];
    const spawnCalls: Array<{ command: string; args: string[]; options: BackendSpawnOptions }> = [];
    let isHealthy = false;
    const manager = new BackendProcess({
      isPackaged: false,
      env: { PATH: "/bin" },
      resourcesPath: "/resources",
      repoRoot: "/repo",
      healthTimeoutMs: 1000,
      pollIntervalMs: 5,
      fetchHealth: async () => (isHealthy ? healthy : unhealthy),
      spawnProcess: (command, args, options) => {
        spawnCalls.push({ command, args, options });
        isHealthy = true;
        return child as unknown as ChildProcess;
      },
      onStatus: (status) => statuses.push(status)
    });

    const starting = manager.start();
    expect(manager.status()).toBe("starting");
    await starting;
    expect(manager.status()).toBe("running");
    expect(statuses).toEqual(["starting", "running"]);
    expect(spawnCalls).toHaveLength(1);
    expect(spawnCalls[0]?.command).toBe("corepack");
    expect(spawnCalls[0]?.options.env.PORT).toBe("4000");
    expect(spawnCalls[0]?.options.env.HOSTNAME).toBe("0.0.0.0");
    expect(spawnCalls[0]?.options.stdio).toBe("ignore");

    manager.stop();
    expect(manager.status()).toBe("stopped");
    expect(child.killCalls).toContain("SIGTERM");
  });

  it("marks failed and kills the child when health never becomes ready", async () => {
    const child = fakeChild();
    const manager = new BackendProcess({
      isPackaged: false,
      env: {},
      resourcesPath: "/resources",
      repoRoot: "/repo",
      healthTimeoutMs: 40,
      pollIntervalMs: 5,
      fetchHealth: async () => unhealthy,
      spawnProcess: () => child as unknown as ChildProcess
    });

    await manager.start();
    expect(manager.status()).toBe("failed");
    expect(child.killCalls).toContain("SIGTERM");
  });

  it("attaches to an existing healthy gateway without spawning or killing it", async () => {
    const manager = new BackendProcess({
      isPackaged: false,
      env: {},
      resourcesPath: "/resources",
      repoRoot: "/repo",
      fetchHealth: async () => healthy,
      spawnProcess: () => {
        throw new Error("must not spawn when a gateway is already healthy");
      }
    });

    await manager.start();
    expect(manager.status()).toBe("running");
    manager.stop();
    expect(manager.status()).toBe("stopped");
  });

  it("honours the remote-API fallback flag", async () => {
    const manager = new BackendProcess({
      isPackaged: true,
      env: { POS_SKIP_MANAGED_BACKEND: "1" },
      resourcesPath: "/resources",
      spawnProcess: () => {
        throw new Error("must not spawn when opted out");
      }
    });

    await manager.start();
    expect(manager.status()).toBe("stopped");
  });

  it("does not start a local gateway in the default packaged (production API) mode", async () => {
    const manager = new BackendProcess({
      isPackaged: true,
      env: {},
      resourcesPath: "/resources",
      spawnProcess: () => {
        throw new Error("production mode must not spawn a local gateway");
      }
    });
    await manager.start();
    expect(manager.status()).toBe("stopped");
  });

  it("fails fast when packaged backend assets are missing", async () => {
    const resourcesPath = fs.mkdtempSync(path.join(os.tmpdir(), "desktop-backend-test-"));
    const manager = new BackendProcess({
      isPackaged: true,
      env: { POS_MANAGED_BACKEND: "1" },
      resourcesPath,
      fetchHealth: async () => unhealthy,
      spawnProcess: () => {
        throw new Error("must not spawn without a bundled gateway");
      }
    });

    try {
      await manager.start();
      expect(manager.status()).toBe("failed");
    } finally {
      fs.rmSync(path.join(resourcesPath, "backend-dist"), { recursive: true, force: true });
      fs.rmSync(resourcesPath, { recursive: true, force: true });
    }
  });
});

describe("Next proxy wrapper environment", () => {
  it("points the bundled web server at the loopback backend on 0.0.0.0:3000", () => {
    const webEnv = buildWebServerEnv(
      { BACKEND_ORIGIN: "http://127.0.0.1:4000", POS_PAIRING_TOKEN: "pairing-token" },
      "http://127.0.0.1:4000/api",
      3000
    );
    expect(webEnv.HOSTNAME).toBe("0.0.0.0");
    expect(webEnv.PORT).toBe("3000");
    expect(webEnv.ELECTRON_RUN_AS_NODE).toBe("1");
    expect(webEnv.BACKEND_ORIGIN).toBe("http://127.0.0.1:4000");
  });

  it("builds the backend before packaging and targets production by default", () => {
    const source = fs.readFileSync(path.join(repoRoot, "scripts", "build-desktop-prod.mjs"), "utf8");
    expect(source).toContain('"workspace", "@restaurant-pos/backend", "build"');
    expect(source).toContain("BACKEND_ORIGIN: backendOrigin");
    expect(source).toContain("NEXT_PUBLIC_SOCKET_URL: socketUrl");
    expect(source).toContain('const prodBackendOrigin = "https://skyview-all-api.onrender.com"');
    expect(source).toContain('const localBackendOrigin = "http://127.0.0.1:4000"');
  });
});

describe("app:getLanInfo backend status", () => {
  const lanInfo: LanInfo = {
    url: "http://192.168.4.2:3000",
    ip: "192.168.4.2",
    port: 3000,
    pairingToken: "pairing-token",
    status: "running",
    interfaceName: "Wi-Fi"
  };

  function harness(backendStatus?: BackendStatus): Map<string, (event: unknown, raw: unknown) => Promise<unknown>> {
    const handlers = new Map<string, (event: unknown, raw: unknown) => Promise<unknown>>();
    const ipcMain = {
      handle: (channel: string, listener: (event: unknown, raw: unknown) => Promise<unknown>) => {
        handlers.set(channel, listener);
      },
      removeHandler: () => undefined,
      on: () => undefined,
      removeListener: () => undefined
    } as unknown as ElectronApi["ipcMain"];
    const services = {
      getLocale: () => "en",
      webLoader: { getLanInfo: () => lanInfo },
      ...(backendStatus ? { backend: { status: () => backendStatus } } : {})
    } as unknown as DesktopServices;
    registerIpcHandlers({ ipcMain } as ElectronApi, services);
    return handlers;
  }

  it("includes the manager status and validates through the Zod schema", async () => {
    const handler = harness("running").get(CHANNELS.appGetLanInfo);
    expect(handler).toBeTruthy();
    const result = (await handler?.({}, undefined)) as IpcResult<LanInfo>;
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.backendStatus).toBe("running");
      expect(lanInfoSchema.safeParse(result.data).success).toBe(true);
    }
  });

  it("keeps the previous shape when no backend manager is present", async () => {
    const handler = harness().get(CHANNELS.appGetLanInfo);
    const result = (await handler?.({}, undefined)) as IpcResult<LanInfo>;
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data).toEqual(lanInfo);
  });
});

describe("packaged backend runtime configuration", () => {
  it("resolves the default env file inside userData and honours overrides", () => {
    expect(resolveBackendEnvFilePath({}, "/data/user")).toBe(path.join("/data/user", "backend.env"));
    expect(resolveBackendEnvFilePath({ POS_BACKEND_ENV_FILE: "  custom.env " }, "/data/user")).toBe(
      path.join("/data/user", "custom.env"),
    );
    // Use a platform-neutral absolute path: "C:/..." is absolute on Windows but
    // relative on Linux/macOS, which made this test fail in GitHub Actions.
    const absolutePath = path.resolve(path.sep, "secrets", "backend.env");
    expect(resolveBackendEnvFilePath({ POS_BACKEND_ENV_FILE: absolutePath }, "/data/user")).toBe(
      absolutePath,
    );
    expect(resolveBackendEnvFilePath({})).toBeUndefined();
  });

  it("parses comments, export prefixes and quoted values without executing them", () => {
    const parsed = parseBackendEnvFile(`
      # paired secret
      export POS_PAIRING_TOKEN="pair-token"
      DATABASE_URL='postgres://user:pw@host:5432/db'
      BAD KEY=value
      EMPTY=
    `);
    expect(parsed.POS_PAIRING_TOKEN).toBe("pair-token");
    expect(parsed.DATABASE_URL).toBe("postgres://user:pw@host:5432/db");
    expect(parsed.EMPTY).toBe("");
    expect(parsed["BAD KEY"]).toBeUndefined();
    expect(Object.keys(parsed)).not.toContain("# paired secret");
  });

  it("ignores a missing env file so development still works", () => {
    expect(readBackendEnvFile(path.join(os.tmpdir(), "missing-backend-env-file"))).toEqual({});
    expect(readBackendEnvFile(undefined)).toEqual({});
  });

  it("merges file secrets while forcing the managed port and bind address", () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "desktop-env-test-")), "backend.env");
    fs.writeFileSync(file, "DATABASE_URL=postgres://file-secret@db/app\nPOS_PAIRING_TOKEN=file-token\nPORT=9999\n");
    try {
      const env = buildBackendEnv(
        { ...process.env, ...readBackendEnvFile(file) },
        4000,
        true,
      );
      expect(env.DATABASE_URL).toBe("postgres://file-secret@db/app");
      expect(env.POS_PAIRING_TOKEN).toBe("file-token");
      expect(env.PORT).toBe("4000");
      expect(env.HOSTNAME).toBe("0.0.0.0");
      expect(env.ELECTRON_RUN_AS_NODE).toBe("1");
      expect(JSON.stringify(backendLogDetails(resolveBackendCommand({
        isPackaged: true,
        resourcesPath: "/resources",
      }), 4000, true))).not.toContain("file-secret");
    } finally {
      fs.rmSync(path.dirname(file), { recursive: true, force: true });
    }
  });

  it("never lets spawned servers inherit the runner's Node IPC channel", () => {
    const inherited = { PATH: "/bin", NODE_CHANNEL_FD: "7", NODE_CHANNEL_DEBUG: "1" };
    const backendEnv = buildBackendEnv(inherited, 4000, true);
    expect(backendEnv.NODE_CHANNEL_FD).toBeUndefined();
    expect(backendEnv.NODE_CHANNEL_DEBUG).toBeUndefined();

    const webEnv = buildWebServerEnv(inherited, "http://127.0.0.1:4000/api", 3000);
    expect(webEnv.NODE_CHANNEL_FD).toBeUndefined();
    expect(webEnv.NODE_CHANNEL_DEBUG).toBeUndefined();
    expect(webEnv.PORT).toBe("3000");
  });
});
