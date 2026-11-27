import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { resolveStartupConfig, sanitizeStartupConfig } from "../src/config/startup";

describe("startup configuration", () => {
  it("ignores non-loopback web URLs and defaults to the dev server", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pos-startup-test-"));
    const config = resolveStartupConfig({
      isPackaged: false,
      env: { POS_WEB_URL: "https://example.com" },
      userDataPath: directory
    });
    expect(config.webUrl).toBe("http://localhost:3000/");
    expect(config.apiBaseUrl).toBe("http://localhost:4000/api");
  });

  it("removes internal update URLs from the renderer view", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pos-startup-test-"));
    const config = resolveStartupConfig({
      isPackaged: true,
      env: { POS_UPDATE_URL: "https://updates.example.com/stable" },
      userDataPath: directory
    });
    const publicConfig = sanitizeStartupConfig(config) as Record<string, unknown>;
    expect("updateFeedUrl" in publicConfig).toBe(false);
  });
});
