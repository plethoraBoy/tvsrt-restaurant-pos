import { describe, expect, it } from "vitest";
import {
  resolveErrorKey,
  resolveLocalizedError,
  translateKnownMessage,
} from "@/lib/messages";

describe("localized message resolution", () => {
  it("translates stable validation keys and ignores unknown free text", () => {
    expect(translateKnownMessage("en", "validation.name.required", "common.states.error")).toBe(
      "Name is required",
    );
    expect(translateKnownMessage("ta", "validation.name.required", "common.states.error")).toBe(
      "பெயர் தேவை",
    );
    expect(
      translateKnownMessage("ta", "backend wrote: column `name` may not be null", "common.states.error"),
    ).toBe("ஏதோ தவறு நிகழ்ந்தது");
  });

  it("uses the shared API resolver for network failures", () => {
    const networkError = {
      name: "ApiError",
      code: "NETWORK_ERROR",
      status: 0,
      payload: { code: "NETWORK_ERROR" },
      message: "fetch failed at 10.0.0.4:4000",
    };

    expect(resolveLocalizedError("en", networkError, "api.errors.internal")).toBe(
      "Unable to reach the server. Check your connection and try again.",
    );
    expect(resolveLocalizedError("ta", networkError, "api.errors.internal")).toBe(
      "சேவையகத்தை அடைய முடியவில்லை. இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.",
    );
    expect(resolveErrorKey(networkError, "api.errors.internal")).toBe("api.errors.network");
  });

  it("never renders raw backend text for validation failures", () => {
    const apiError = {
      name: "ApiError",
      status: 422,
      code: "API_ERROR",
      payload: { code: "SOME_INTERNAL_VALIDATION_CODE" },
      message: "Raw SQL constraint failed on orders.total",
    };

    const en = resolveLocalizedError("en", apiError, "api.errors.internal");
    const ta = resolveLocalizedError("ta", apiError, "api.errors.internal");

    expect(en).toBe("Please check the highlighted fields.");
    expect(ta).toBe("சுட்டிக்காட்டப்பட்ட புலங்களைச் சரிபார்க்கவும்.");
    expect(`${en} ${ta}`).not.toContain("Raw SQL");
  });

  it("matches the shared resolver for generic API errors", () => {
    const apiError = {
      name: "ApiError",
      code: "API_ERROR",
      status: 500,
      message: "Internal panic at orders.ts:42",
    };

    expect(resolveErrorKey(apiError, "api.errors.internal")).toBe("api.errors.internal");
    expect(resolveLocalizedError("en", apiError, "api.errors.internal")).toBe(
      "Something went wrong. Please try again.",
    );
  });

  it("uses a translated fallback for local storage errors", () => {
    const error = new Error("Local storage is unavailable");
    expect(resolveLocalizedError("ta", error, "auth.storageUnavailable")).toBe(
      "உங்கள் அமர்வைப் பாதுகாப்பாக சேமிக்க முடியவில்லை. மீண்டும் முயற்சிக்கவும்.",
    );
    expect(resolveErrorKey(error, "auth.storageUnavailable")).toBe("auth.storageUnavailable");
  });
});
