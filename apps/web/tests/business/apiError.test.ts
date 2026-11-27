import { describe, expect, it } from "vitest";
import { MESSAGES } from "@restaurant-pos/shared";
import { apiErrorMessage } from "../../src/components/business/apiError";

describe("apiErrorMessage", () => {
  it("uses the stable backend code instead of free-text server messages", () => {
    const error = {
      payload: {
        statusCode: 400,
        code: "validationFailed",
        message: "Refund exceeds the outstanding paid amount",
      },
    };
    expect(apiErrorMessage(error, "en")).toBe(MESSAGES.en.api.errors.validationFailed);
    expect(apiErrorMessage(error, "ta")).toBe(MESSAGES.ta.api.errors.validationFailed);
  });

  it("maps statuses and ignores string/array payload free text", () => {
    expect(apiErrorMessage({ response: { data: "Branch code is required" } }, "en")).toBe(
      MESSAGES.en.api.errors.internal,
    );
    expect(
      apiErrorMessage({ response: { data: { message: ["Invalid value", "Other"] } } }, "en"),
    ).toBe(MESSAGES.en.api.errors.internal);
    expect(apiErrorMessage(null, "en")).toBe(MESSAGES.en.api.errors.internal);
  });
});
