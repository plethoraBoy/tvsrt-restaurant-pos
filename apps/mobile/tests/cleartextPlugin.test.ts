import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { afterEach, describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const plugin = require("../plugins/withCleartextTraffic.js") as {
  (config: { mods: Record<string, unknown> }): {
    mods: {
      android: {
        manifest: (input: {
          modResults: { manifest: { application: Array<{ $?: Record<string, string> }> } };
        }) => Promise<{
          modResults: { manifest: { application: Array<{ $?: Record<string, string> }> } };
        }>;
        dangerous: (input: {
          modRequest: { platformProjectRoot: string };
          modResults: Record<string, unknown>;
        }) => Promise<unknown>;
      };
    };
  };
  DEBUG_MANIFEST: string;
  debugManifestPath: (root: string) => string;
};

const createdRoots: string[] = [];
afterEach(() => {
  for (const root of createdRoots.splice(0)) {
    if (path.basename(root).startsWith("skyview-cleartext-")) {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }
});

describe("android cleartext config plugin", () => {
  it("enables cleartext in the release manifest for trusted LAN POS use", async () => {
    const config = plugin({ mods: {} });
    const result = await config.mods.android.manifest({
      modResults: { manifest: { application: [{ $: { "android:usesCleartextTraffic": "true" } }] } },
    });

    expect(result.modResults.manifest.application[0].$?.["android:usesCleartextTraffic"]).toBe(
      "true",
    );
  });

  it("writes a debug-only manifest that opts into LAN cleartext", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "skyview-cleartext-"));
    createdRoots.push(root);
    const config = plugin({ mods: {} });

    await config.mods.android.dangerous({
      modRequest: { platformProjectRoot: root },
      modResults: {},
    });

    const destination = plugin.debugManifestPath(root);
    expect(fs.readFileSync(destination, "utf8")).toBe(plugin.DEBUG_MANIFEST);
    expect(plugin.DEBUG_MANIFEST).toContain('android:usesCleartextTraffic="true"');
  });
});
