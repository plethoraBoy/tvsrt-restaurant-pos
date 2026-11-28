import { describe, expect, it } from "vitest";
import { registerIpcHandlers } from "../src/main/ipc";
import type { DesktopServices } from "../src/main/services";
import {
  DEFAULT_WEB_PORT,
  WebAppLoader,
  buildWebServerEnv,
  resolveWebPort,
  selectLanAddress,
  type LanInfo,
  type LanNetworkInterface,
  type LanNetworkInterfaces
} from "../src/main/web-loader";
import { CHANNELS } from "../src/shared/channels";
import { lanInfoSchema, type IpcResult, type StartupConfig } from "../src/shared/contract";
import type { ElectronApi } from "../src/types/electron";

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

function iface(
  name: string,
  entries: Array<{ address: string; internal?: boolean; family?: string | number }>
): LanNetworkInterface[] {
  return entries.map((entry) => ({
    address: entry.address,
    internal: entry.internal ?? false,
    family: entry.family ?? "IPv4"
  }));
}

const validLanInfo: LanInfo = {
  url: "http://192.168.4.2:3000",
  ip: "192.168.4.2",
  port: 3000,
  pairingToken: "pos-secret",
  status: "running",
  interfaceName: "Wi-Fi",
  backendMode: "prod"
};

describe("LAN IP selection", () => {
  it("prefers 192.168 addresses and is deterministic across interface order", () => {
    const interfaces: LanNetworkInterfaces = {
      "Ethernet 2": iface("Ethernet 2", [{ address: "10.0.0.5" }, { address: "172.16.4.9" }]),
      "Wi-Fi": iface("Wi-Fi", [{ address: "192.168.1.24" }, { address: "192.168.1.25" }])
    };
    const expected = { ip: "192.168.1.24", interfaceName: "Wi-Fi" };
    expect(selectLanAddress(interfaces)).toEqual(expected);
    expect(selectLanAddress({ "Wi-Fi": interfaces["Wi-Fi"], "Ethernet 2": interfaces["Ethernet 2"] })).toEqual(
      expected
    );
  });

  it("prefers 10/8 over 172.16-31/12", () => {
    const interfaces: LanNetworkInterfaces = {
      Ethernet: iface("Ethernet", [{ address: "172.20.0.2" }, { address: "10.1.2.3" }])
    };
    expect(selectLanAddress(interfaces)).toEqual({ ip: "10.1.2.3", interfaceName: "Ethernet" });
  });

  it("skips internal, loopback, link-local, IPv6 and public addresses", () => {
    const interfaces: LanNetworkInterfaces = {
      lo: iface("lo", [
        { address: "127.0.0.1", internal: true },
        { address: "::1", family: "IPv6" }
      ]),
      VirtualBox: iface("VirtualBox", [{ address: "169.254.3.4" }, { address: "8.8.8.8" }]),
      "Wi-Fi": iface("Wi-Fi", [
        { address: "2001:db8::1", family: "IPv6" },
        { address: "10.4.5.6" }
      ])
    };
    expect(selectLanAddress(interfaces)).toEqual({ ip: "10.4.5.6", interfaceName: "Wi-Fi" });
  });

  it("returns undefined when no private LAN IPv4 exists", () => {
    const interfaces: LanNetworkInterfaces = {
      lo: iface("lo", [{ address: "127.0.0.1", internal: true }]),
      wan: iface("wan", [{ address: "203.0.113.9" }, { address: "169.254.10.1" }])
    };
    expect(selectLanAddress(interfaces)).toBeUndefined();
  });
});

describe("bundled web server host and port", () => {
  it("defaults to port 3000 and honours POS_DESKTOP_WEB_PORT", () => {
    expect(DEFAULT_WEB_PORT).toBe(3000);
    expect(resolveWebPort({})).toBe(3000);
    expect(resolveWebPort({ POS_DESKTOP_WEB_PORT: "4010" })).toBe(4010);
    expect(resolveWebPort({ POS_DESKTOP_WEB_PORT: "80" })).toBe(3000);
    expect(resolveWebPort({ POS_DESKTOP_WEB_PORT: "not-a-port" })).toBe(3000);
  });

  it("binds the standalone server to 0.0.0.0 while keeping the internal API URL", () => {
    const env = buildWebServerEnv(
      { PATH: "/bin", POS_PAIRING_TOKEN: "pos-secret" },
      "http://127.0.0.1:4000/api",
      3000
    );
    expect(env.HOSTNAME).toBe("0.0.0.0");
    expect(env.PORT).toBe("3000");
    expect(env.ELECTRON_RUN_AS_NODE).toBe("1");
    expect(env.POS_API_BASE_URL).toBe("http://127.0.0.1:4000/api");
    expect(env.BACKEND_ORIGIN).toBe("http://127.0.0.1:4000");
    expect(env.POS_PAIRING_TOKEN).toBe("pos-secret");
    expect(env.PATH).toBe("/bin");
  });

  it("points the bundled web server at the deployed API origin", () => {
    const env = buildWebServerEnv({}, "https://skyview-all-api.onrender.com/api", 3000);
    expect(env.BACKEND_ORIGIN).toBe("https://skyview-all-api.onrender.com");
  });
});

describe("app:getLanInfo", () => {
  it("returns the LAN origin, port and configured pairing token", () => {
    const loader = new WebAppLoader({
      isPackaged: true,
      config,
      resourcesPath: "/resources",
      env: { POS_PAIRING_TOKEN: "pos-secret" },
      networkInterfaces: () => ({ "Wi-Fi": iface("Wi-Fi", [{ address: "192.168.4.2" }]) })
    });
    expect(loader.getLanInfo()).toEqual(validLanInfo);
  });

  it("reports no-lan when there is no private IPv4", () => {
    const loader = new WebAppLoader({
      isPackaged: true,
      config,
      resourcesPath: "/resources",
      env: { POS_PAIRING_TOKEN: "pos-secret", POS_DESKTOP_WEB_PORT: "4100" },
      networkInterfaces: () => ({ lo: iface("lo", [{ address: "127.0.0.1", internal: true }]) })
    });
    const info = loader.getLanInfo();
    expect(info.status).toBe("no-lan");
    expect(info.url).toBe("");
    expect(info.ip).toBe("");
    expect(info.port).toBe(4100);
    expect(info.pairingToken).toBe("pos-secret");
  });

  it("validates the response schema", () => {
    expect(lanInfoSchema.safeParse(validLanInfo).success).toBe(true);
    expect(lanInfoSchema.safeParse({ ...validLanInfo, status: "bogus" }).success).toBe(false);
    expect(lanInfoSchema.safeParse({ ...validLanInfo, port: 80 }).success).toBe(false);
    expect(lanInfoSchema.safeParse({ ...validLanInfo, pairingToken: undefined }).success).toBe(false);
  });

  it("serves validated data through the allowlisted IPC channel", async () => {
    const handlers = createHarness(validLanInfo);
    const handler = handlers.get(CHANNELS.appGetLanInfo);
    expect(handler).toBeTruthy();

    const result = (await handler?.({}, undefined)) as IpcResult<LanInfo>;
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data).toEqual(validLanInfo);
  });

  it("rejects a malformed IPC response", async () => {
    const handlers = createHarness({ ...validLanInfo, status: "bogus" });
    const handler = handlers.get(CHANNELS.appGetLanInfo);
    expect(handler).toBeTruthy();

    const result = (await handler?.({}, undefined)) as IpcResult<LanInfo>;
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("INTERNAL_ERROR");
  });
});

function createHarness(lanInfo: unknown): Map<string, (event: unknown, raw: unknown) => Promise<unknown>> {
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
    webLoader: { getLanInfo: () => lanInfo }
  } as unknown as DesktopServices;
  registerIpcHandlers({ ipcMain } as ElectronApi, services);
  return handlers;
}
