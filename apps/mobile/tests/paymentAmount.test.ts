import { describe, expect, it } from "vitest";
import {
  capPaymentAmountMinor,
  outstandingAmountMinor,
  paidAmountMinor,
} from "@/lib/paymentAmount";

describe("payment amount guards", () => {
  it("sums only non-refunded payments", () => {
    expect(
      paidAmountMinor([
        { amountMinor: 12000 },
        { amountMinor: 5000, status: "PAID" },
        { amountMinor: 7000, status: "REFUNDED" },
      ]),
    ).toBe(17000);
    expect(paidAmountMinor([{ amount: 42.5 }])).toBe(4250);
  });

  it("never reports a negative balance", () => {
    expect(outstandingAmountMinor(20000, [{ amountMinor: 8000 }])).toBe(12000);
    expect(outstandingAmountMinor(20000, [{ amountMinor: 25000 }])).toBe(0);
  });

  it("caps a payment at the outstanding balance", () => {
    expect(capPaymentAmountMinor(30000, 12000)).toBe(12000);
    expect(capPaymentAmountMinor(5000, 12000)).toBe(5000);
    expect(capPaymentAmountMinor(-100, 12000)).toBe(0);
  });
});
