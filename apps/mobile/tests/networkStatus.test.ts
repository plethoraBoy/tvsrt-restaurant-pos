import { describe, expect, it } from "vitest";
import { hasUsableConnection } from "@/lib/networkStatus";

describe("LAN-first connectivity check", () => {
  it("allows a connected interface even when WAN internet is unreachable", () => {
    expect(hasUsableConnection({ isConnected: true, isInternetReachable: false })).toBe(true);
    expect(hasUsableConnection({ isConnected: true, isInternetReachable: null })).toBe(true);
  });

  it("only treats an explicitly disconnected interface as offline", () => {
    expect(hasUsableConnection({ isConnected: false, isInternetReachable: true })).toBe(false);
    expect(hasUsableConnection({})).toBe(true);
  });
});
