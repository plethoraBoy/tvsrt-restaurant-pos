import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { WebAppLoader } from "../src/main/web-loader";
import type { StartupConfig } from "../src/shared/contract";

const config: StartupConfig = {
  apiBaseUrl: "http://localhost:4000/api",
  theme: "system",
  locale: "en",
  fullscreen: false,
  offlineEnabled: true,
  autoUpdate: false,
  hardware: {
    receiptWidth: "80mm",
    printerConnection: "native",
    scannerEnabled: false,
    scannerMinLength: 8,
    scannerMaxLength: 128,
    interKeyDelayMs: 50
  }
};

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

async function waitForPidFile(file: string): Promise<number | undefined> {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (fs.existsSync(file)) return Number(fs.readFileSync(file, "utf8"));
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  return undefined;
}

describe("WebAppLoader", () => {
  it("kills the spawned standalone server when startup health check fails", async () => {
    const resourcesPath = fs.mkdtempSync(path.join(os.tmpdir(), "pos-web-loader-test-"));
    const serverPath = path.join(resourcesPath, "web", "standalone", "apps", "web", "server.js");
    const pidFile = path.join(resourcesPath, "server.pid");
    fs.mkdirSync(path.dirname(serverPath), { recursive: true });
    fs.writeFileSync(
      serverPath,
      `require("node:fs").writeFileSync(${JSON.stringify(pidFile)}, String(process.pid)); setInterval(() => {}, 1000);`
    );

    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;

    try {
      const loader = new WebAppLoader({
        isPackaged: true,
        config,
        resourcesPath,
        env: {},
        webStartupTimeoutMs: 10
      });

      let rejected = false;
      try {
        await loader.resolve();
      } catch {
        rejected = true;
      }
      expect(rejected).toBe(true);

      const pid = await waitForPidFile(pidFile);
      expect(pid).toBeTruthy();
      if (pid) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        const running = isAlive(pid);
        if (running) process.kill(pid);
        expect(running).toBe(false);
      }
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
