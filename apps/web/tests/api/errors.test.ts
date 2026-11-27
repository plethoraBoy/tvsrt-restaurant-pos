import { describe, expect, it } from "vitest";
import {
  classifyApiError,
  isRetryableApiError,
  normalizeApiError,
} from "../../src/lib/api/errors";

describe("API error normalization", () => {
  it("classifies axios network failures as retryable", () => {
    const error = { code: "ERR_NETWORK", message: "Network Error" };
    expect(classifyApiError(error)).toMatchObject({ kind: "network", code: "ERR_NETWORK" });
    expect(isRetryableApiError(error)).toBe(true);
  });

  it("classifies 5xx as retryable server errors", () => {
    const error = { response: { status: 503, data: { statusCode: 503, code: "SERVICE_UNAVAILABLE" } } };
    expect(classifyApiError(error)).toMatchObject({ kind: "server", status: 503 });
    expect(isRetryableApiError(error)).toBe(true);
  });

  it("never retries auth, validation or conflict failures", () => {
    const cases = [
      { response: { status: 401, data: { statusCode: 401, code: "UNAUTHORIZED" } } },
      { response: { status: 422, data: { statusCode: 422, code: "VALIDATION_FAILED" } } },
      { response: { status: 409, data: { statusCode: 409, code: "VERSION_CONFLICT" } } },
    ];
    for (const error of cases) {
      expect(isRetryableApiError(error)).toBe(false);
    }
    expect(classifyApiError(cases[2])).toMatchObject({ kind: "conflict", status: 409 });
  });

  it("uses the existing localized resolver for user-safe text", () => {
    const error = { response: { status: 401, data: { statusCode: 401, code: "UNAUTHORIZED" } } };
    const result = normalizeApiError(error, "en");
    expect(result.kind).toBe("auth");
    expect(result.message).toBeTruthy();
    expect(result.message).not.toContain("UNAUTHORIZED");
  });
});
