import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  operatingModeForRole,
  resolveNetworkModeStatus,
  NETWORK_STATUS_LABELS,
} from "@/features/network/mode";

const mobileRoot = fileURLToPath(new URL("../", import.meta.url));
const read = (relative: string) => fs.readFileSync(path.join(mobileRoot, relative), "utf8");

describe("operating modes", () => {
  it("treats admin roles as remote-capable", () => {
    expect(operatingModeForRole("Super Admin")).toBe("admin");
    expect(operatingModeForRole("Restaurant Owner")).toBe("admin");
    expect(operatingModeForRole("Branch Manager")).toBe("admin");
  });

  it("fails closed to captain mode for floor and unknown roles", () => {
    expect(operatingModeForRole("Waiter")).toBe("captain");
    expect(operatingModeForRole("Kitchen Staff")).toBe("captain");
    expect(operatingModeForRole(null)).toBe("captain");
  });

  it("blocks captain order operations when the restaurant server is unreachable", () => {
    const status = resolveNetworkModeStatus({
      mode: "captain",
      internetConnected: true,
      authenticated: true,
      serverOnline: false,
    });
    expect(status).toBe("network-required");
    expect(NETWORK_STATUS_LABELS[status]).toContain("Restaurant Network Required");
  });

  it("allows admin mode on external networks", () => {
    expect(
      resolveNetworkModeStatus({
        mode: "admin",
        internetConnected: true,
        authenticated: true,
        serverOnline: true,
      }),
    ).toBe("connected");
  });

  it("sends a registered device id on every paired request", () => {
    const client = read("src/lib/api/client.ts");
    const headers = read("src/lib/api/deviceHeaders.ts");
    expect(client).toContain("applyDeviceHeader");
    expect(headers).toContain("X-Device-Id");
  });

  it("renders the network restriction in the shell", () => {
    const shell = read("src/app/(app)/_layout.tsx");
    const mode = read("src/features/network/mode.ts");
    expect(shell).toContain("useNetworkMode");
    expect(shell).toContain("network.restricted");
    expect(mode).toContain("Restaurant Network Required");
  });
});
