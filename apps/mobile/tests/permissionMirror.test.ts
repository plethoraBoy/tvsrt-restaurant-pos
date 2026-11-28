import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const mobileRoot = fileURLToPath(new URL("../", import.meta.url));
const read = (relative: string) => fs.readFileSync(path.join(mobileRoot, relative), "utf8");

describe("PIN session integration", () => {
  it("mirrors session grants into AccessProvider", () => {
    const provider = read("src/providers/AccessProvider.tsx");
    expect(provider).toContain("useSessionStore");
    expect(provider).toContain("sessionAuthenticated");
    expect(provider).toContain("if (sessionAuthenticated && sessionPermissions) return sessionPermissions;");
  });

  it("keeps both API clients on the configured server", () => {
    const session = read("src/store/session.ts");
    expect(session).toContain('from "@/lib/api"');
    expect(session).toContain('from "@/lib/api/client"');
    expect(session).toContain("setApiBaseUrl(connection.serverUrl)");
    expect(session).toContain("setApiBaseUrl(allowed)");
    expect(session).toContain("allowedBackendUrl(serverUrl");
  });

  it("shows the account role and session grants in Settings", () => {
    const settings = read("src/features/settings/SettingsScreenContent.tsx");
    expect(settings).toContain("user.role");
    expect(settings).toContain("permissions?.length");
  });
});
