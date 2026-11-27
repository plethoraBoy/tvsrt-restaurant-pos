import { describe, expect, it } from "vitest";
import {
  buildPaymentRequest,
  buildReceiptRequest,
  calculateChangeMinor,
} from "@/lib/pos/checkout";

describe("POS checkout helpers", () => {
  it("calculates display-only change and never goes negative", () => {
    expect(calculateChangeMinor(12050, 20000)).toBe(7950);
    expect(calculateChangeMinor(12050, 12050)).toBe(0);
    expect(calculateChangeMinor(12050, 10000)).toBe(0);
  });

  it("builds the existing POST /payments body in rupees", () => {
    expect(buildPaymentRequest("order-1", "UPI", 12050)).toEqual({
      orderId: "order-1",
      method: "UPI",
      amount: "120.50",
    });
  });

  it("routes thermal formats to text receipts and A4 to the PDF endpoint", () => {
    expect(buildReceiptRequest("inv-1", "58mm", "en")).toEqual({
      url: "/invoices/inv-1/receipt?format=58mm&locale=en",
      responseType: "text",
    });
    expect(buildReceiptRequest("inv-1", "A4", "ta-IN")).toEqual({
      url: "/invoices/inv-1/pdf?format=a4&locale=ta-IN",
      responseType: "blob",
    });
  });
});
