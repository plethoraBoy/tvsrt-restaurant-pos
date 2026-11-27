import { describe, expect, it } from "vitest";
import { classifySyncFailure, isRetryableSyncFailure } from "@/lib/syncErrors";

describe("offline sync error classification", () => {
  it("retries transport and server failures only", () => {
    expect(classifySyncFailure({ status: 0 })).toBe("retryable");
    expect(classifySyncFailure({ code: "NETWORK_ERROR" })).toBe("retryable");
    expect(classifySyncFailure({ code: "TIMEOUT" })).toBe("retryable");
    expect(classifySyncFailure({ status: 500 })).toBe("retryable");
    expect(classifySyncFailure({ status: 503, payload: { code: "INTERNAL" } })).toBe("retryable");
  });

  it("treats 4xx and validation failures as terminal", () => {
    expect(classifySyncFailure({ status: 400 })).toBe("terminal");
    expect(classifySyncFailure({ status: 401 })).toBe("terminal");
    expect(classifySyncFailure({ status: 409, payload: { code: "CONFLICT" } })).toBe("terminal");
    expect(classifySyncFailure({ status: 422 })).toBe("terminal");
    expect(classifySyncFailure(new Error("validation failed"))).toBe("terminal");
  });

  it("exposes a boolean helper for call sites", () => {
    expect(isRetryableSyncFailure({ status: 502 })).toBe(true);
    expect(isRetryableSyncFailure({ status: 404 })).toBe(false);
  });
});
