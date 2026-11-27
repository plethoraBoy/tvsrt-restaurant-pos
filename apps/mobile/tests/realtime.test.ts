import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const mobileRoot = fileURLToPath(new URL("../", import.meta.url));
const read = (relative: string) => fs.readFileSync(path.join(mobileRoot, relative), "utf8");

describe("realtime consumption", () => {
  it("uses the backend socket rooms with the current session credentials", () => {
    const socket = read("src/features/realtime/socket.ts");
    expect(socket).toContain('socket.io-client');
    expect(socket).toContain('"join:branch"');
    expect(socket).toContain('"join:kitchen"');
    expect(socket).toContain("pairingToken");
    expect(socket).toContain("accessToken");
  });

  it("invalidates query caches only and keeps server data out of Zustand", () => {
    const provider = read("src/features/realtime/RealtimeProvider.tsx");
    for (const event of ["order:new", "order:updated", "ticket:updated", "item:updated"]) {
      expect(provider).toContain(`"${event}"`);
    }
    expect(provider).toContain("invalidateQueries");
    expect(provider).not.toContain("useSessionStore.setState");
  });

  it("mounts the realtime provider in the root provider chain", () => {
    const providers = read("src/providers/AppProviders.tsx");
    expect(providers).toContain("<RealtimeProvider>");
  });
});
