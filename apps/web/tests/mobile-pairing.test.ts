import { describe, expect, it } from "vitest";
import { buildPairingQrPayload } from "../src/lib/mobile-pairing";

describe("mobile pairing QR payload", () => {
  it("encodes the canonical API URL and the pairing token", () => {
    const payload = JSON.parse(
      buildPairingQrPayload({ serverUrl: "http://192.168.1.24:3000", pairingToken: "pair-token" }),
    );
    expect(payload).toEqual({
      serverUrl: "http://192.168.1.24:3000/api",
      pairingToken: "pair-token",
    });
  });

  it("does not duplicate the /api path when it is already present", () => {
    const payload = JSON.parse(
      buildPairingQrPayload({ serverUrl: "http://192.168.1.24:3000/api///" }),
    );
    expect(payload.serverUrl).toBe("http://192.168.1.24:3000/api");
    expect(payload.pairingToken).toBeUndefined();
  });

  it("omits a blank pairing token so optional pairing still works", () => {
    const payload = JSON.parse(
      buildPairingQrPayload({ serverUrl: "http://10.0.0.4:3000", pairingToken: "   " }),
    );
    expect(payload).toEqual({ serverUrl: "http://10.0.0.4:3000/api" });
  });

  it("rejects unusable URLs instead of emitting an ambiguous code", () => {
    expect(() => buildPairingQrPayload({ serverUrl: "   " })).toThrow(/LAN server URL/);
    expect(() => buildPairingQrPayload({ serverUrl: "192.168.1.24:3000" })).toThrow(/http/);
  });
});
