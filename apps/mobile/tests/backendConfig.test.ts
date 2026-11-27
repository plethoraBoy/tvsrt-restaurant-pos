import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { allowedBackendUrl, normalizeBackendUrl } from "@/lib/backendPolicy";

const mobileRoot = fileURLToPath(new URL("../", import.meta.url));
const read = (relative: string) => fs.readFileSync(path.join(mobileRoot, relative), "utf8");

describe("mobile backend configuration", () => {
  it("ships the deployed API as the configured native backend", () => {
    const config = JSON.parse(read("app.json")) as {
      expo: { extra?: { apiBaseUrl?: string; socketUrl?: string } };
    };
    expect(config.expo.extra?.apiBaseUrl).toBe("https://skyview-all-api.onrender.com/api");
    expect(config.expo.extra?.socketUrl).toBe("wss://skyview-all-api.onrender.com");
  });

  it("rejects cleartext overrides in production", () => {
    expect(allowedBackendUrl("http://192.168.0.108:3000", true)).toBeNull();
    expect(allowedBackendUrl("https://skyview-all-api.onrender.com", true)).toBe(
      normalizeBackendUrl("https://skyview-all-api.onrender.com"),
    );
  });
});
