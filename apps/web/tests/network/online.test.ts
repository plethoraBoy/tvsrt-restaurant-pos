import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getConnectivity,
  isBackendReachable,
  resetConnectivityProbe,
} from "../../src/lib/network/online";

const originalOnLine = navigator.onLine;

function setOnLine(value: boolean): void {
  Object.defineProperty(navigator, "onLine", { configurable: true, value });
}

describe("connectivity detection", () => {
  beforeEach(() => {
    resetConnectivityProbe();
    setOnLine(true);
  });

  afterEach(() => {
    setOnLine(originalOnLine);
    vi.unstubAllGlobals();
    resetConnectivityProbe();
  });

  it("does not probe when the browser reports no network interface", async () => {
    setOnLine(false);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await isBackendReachable()).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await getConnectivity()).toBe("offline");
  });

  it("probes the existing health route with HEAD", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    expect(await isBackendReachable()).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/health",
      expect.objectContaining({ method: "HEAD" }),
    );
  });

  it("caches successful probes for the TTL and coalesces concurrent callers", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    const [first, second] = await Promise.all([isBackendReachable(), isBackendReachable()]);
    expect(first).toBe(true);
    expect(second).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await isBackendReachable()).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await isBackendReachable(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("reports offline when the probe fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));
    expect(await isBackendReachable()).toBe(false);
    expect(await getConnectivity()).toBe("offline");
  });
});
