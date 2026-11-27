import { describe, expect, it } from "vitest";
import {
  allowedBackendCandidates,
  allowedBackendUrl,
  backendOrigin,
  isProductionRuntime,
  isSameBackendOrigin,
  normalizeBackendUrl,
} from "@/lib/backendPolicy";

describe("backend URL policy", () => {
  it("keeps the full port when normalizing a bare host", () => {
    expect(normalizeBackendUrl("http://10.0.2.2:4000")).toBe("http://10.0.2.2:4000/api");
    expect(normalizeBackendUrl("192.168.1.5:4000")).toBe("http://192.168.1.5:4000/api");
    expect(normalizeBackendUrl("https://api.example.com")).toBe("https://api.example.com/api");
  });

  it("does not append /api twice and trims stale slashes", () => {
    expect(normalizeBackendUrl("http://10.0.2.2:4000/api/")).toBe("http://10.0.2.2:4000/api");
    expect(normalizeBackendUrl(" https://api.example.com/api ")).toBe("https://api.example.com/api");
  });

  it("rejects cleartext and malformed overrides in release builds", () => {
    expect(allowedBackendUrl("http://10.0.2.2:4000", true)).toBeNull();
    expect(allowedBackendUrl("https://api.example.com", true)).toBe("https://api.example.com/api");
    expect(allowedBackendUrl("not a url", false)).toBeNull();
    expect(isProductionRuntime(true)).toBe(false);
    expect(isProductionRuntime(undefined)).toBe(true);
  });

  it("deduplicates discovery candidates without dropping valid ones", () => {
    expect(
      allowedBackendCandidates(
        ["http://10.0.2.2:4000", "http://10.0.2.2:4000/api", "https://api.example.com"],
        false,
      ),
    ).toEqual(["http://10.0.2.2:4000/api", "https://api.example.com/api"]);
    expect(allowedBackendCandidates(["http://10.0.2.2:4000"], true)).toEqual([]);
  });

  it("compares origins separately from API paths", () => {
    expect(backendOrigin("http://10.0.2.2:4000/api")).toBe("http://10.0.2.2:4000");
    expect(backendOrigin("https://api.example.com/api")).toBe("https://api.example.com");
    expect(isSameBackendOrigin("http://10.0.2.2:4000/a", "http://10.0.2.2:4000/b")).toBe(true);
    expect(isSameBackendOrigin("http://10.0.2.2:4000/api", "http://10.0.2.2:5000/api")).toBe(false);
    expect(isSameBackendOrigin("http://10.0.2.2:4000/api", "https://10.0.2.2:4000/api")).toBe(false);
  });
});
