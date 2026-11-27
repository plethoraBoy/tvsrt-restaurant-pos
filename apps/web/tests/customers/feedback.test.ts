import { describe, expect, it } from "vitest";
import { MAX_FEEDBACK_COMMENT_LENGTH, validateFeedback } from "@/lib/customers/feedback";
import type { CustomerSummary } from "@/lib/customers/types";

const customer: CustomerSummary = { id: "c-1", name: "Ana" };

describe("customer feedback validation", () => {
  it("requires a customer and a rating from 1 to 5", () => {
    expect(validateFeedback(null, 5, "Great")).toEqual({ ok: false, error: "selectCustomer" });
    expect(validateFeedback(customer, 0, "Great")).toEqual({ ok: false, error: "invalidRating" });
    expect(validateFeedback(customer, 6, "Great")).toEqual({ ok: false, error: "invalidRating" });
    expect(validateFeedback(customer, 2.5, "Great")).toEqual({ ok: false, error: "invalidRating" });
  });

  it("trims the comment and omits it when empty", () => {
    expect(validateFeedback(customer, 4, "  Friendly staff  ")).toEqual({
      ok: true,
      payload: { customerId: "c-1", rating: 4, comment: "Friendly staff" },
    });
    expect(validateFeedback(customer, 5, "   ")).toEqual({
      ok: true,
      payload: { customerId: "c-1", rating: 5, comment: undefined },
    });
  });

  it("rejects comments over the maximum length", () => {
    expect(validateFeedback(customer, 3, "x".repeat(MAX_FEEDBACK_COMMENT_LENGTH + 1))).toEqual({
      ok: false,
      error: "commentTooLong",
    });
  });
});
