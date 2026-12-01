import { describe, expect, it } from "vitest";
import { tableBillTotals } from "./live";
import type { OrderSummary } from "./types";

function makeOrder(overrides: Partial<OrderSummary> = {}): OrderSummary {
  return {
    id: "order-1",
    orderNumber: "ORD-1",
    status: "PENDING",
    type: "DINE_IN",
    total: 0,
    tableId: "table-1",
    createdAt: "2026-01-01T00:00:00.000Z",
    itemCount: 0,
    ...overrides,
  };
}

describe("tableBillTotals", () => {
  it("sums every bill component across the open orders", () => {
    const bill = tableBillTotals([
      makeOrder({ subtotal: "100.10", discount: 10, tax: "9.00", serviceCharge: 5, total: "104.10" }),
      makeOrder({ id: "order-2", subtotal: 50, discount: "0", tax: 4.5, serviceCharge: "0", total: 54.5 }),
    ]);

    expect(bill).toEqual({ subtotal: 150.1, discount: 10, tax: 13.5, serviceCharge: 5, total: 158.6 });
  });

  it("avoids floating point drift and treats missing fields as zero", () => {
    const bill = tableBillTotals([makeOrder({ subtotal: 0.1, total: 0.2 }), makeOrder({ subtotal: 0.2, total: 0.2 })]);

    expect(bill.subtotal).toBe(0.3);
    expect(bill.discount).toBe(0);
    expect(bill.tax).toBe(0);
    expect(bill.serviceCharge).toBe(0);
  });

  it("returns zeros for no orders", () => {
    expect(tableBillTotals([])).toEqual({ subtotal: 0, discount: 0, tax: 0, serviceCharge: 0, total: 0 });
  });
});
