import { describe, expect, it } from "vitest";
import { availablePoints, parsePoints, validateRedemption } from "@/lib/customers/loyalty";
import type { CustomerSummary } from "@/lib/customers/types";

const customer: CustomerSummary = { id: "c-1", name: "Ana", loyaltyPoints: "120.75" };

describe("loyalty redemption helpers", () => {
  it("accepts only non-negative whole numbers of points", () => {
    expect(parsePoints(" 50 ")).toBe(50);
    expect(parsePoints("0")).toBe(0);
    expect(parsePoints("50.5")).toBeNull();
    expect(parsePoints("-5")).toBeNull();
    expect(parsePoints("abc")).toBeNull();
    expect(parsePoints("")).toBeNull();
  });

  it("floors decimal balances and treats missing balances as zero", () => {
    expect(availablePoints(customer)).toBe(120);
    expect(availablePoints({ id: "c-2", name: "No points" })).toBe(0);
    expect(availablePoints(null)).toBe(0);
    expect(availablePoints({ id: "c-3", name: "Negative", loyaltyPoints: -4 })).toBe(0);
  });

  it("rejects invalid customers, amounts and balances", () => {
    expect(validateRedemption("10", null)).toEqual({ ok: false, error: "selectCustomer" });
    expect(validateRedemption("10.5", customer)).toEqual({ ok: false, error: "invalidPoints" });
    expect(validateRedemption("0", customer)).toEqual({ ok: false, error: "nonPositivePoints" });
    expect(validateRedemption("121", customer)).toEqual({ ok: false, error: "insufficientPoints" });
  });

  it("builds a REDEEM payload for an allowed amount, including the exact balance", () => {
    expect(validateRedemption("120", customer)).toEqual({
      ok: true,
      payload: { points: 120, type: "REDEEM" },
    });
    expect(validateRedemption("25", customer)).toEqual({
      ok: true,
      payload: { points: 25, type: "REDEEM" },
    });
  });
});
