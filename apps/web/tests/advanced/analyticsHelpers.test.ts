import { describe, expect, it } from "vitest";
import {
  normalizeAnalytics,
  normalizeCustomerRow,
  normalizeReorderAlert,
  normalizeRetentionRow,
  normalizeWastage,
  reorderAlertsToRows,
  toPercent,
} from "@/components/advanced/analyticsHelpers";

describe("analytics helpers", () => {
  it("normalizes alternate top-level keys", () => {
    const data = normalizeAnalytics({
      customerLifetimeValue: [{ id: "c1", name: "Arun", visits: "3", totalSpent: "450.5" }],
      retentionTable: [{ cohort: "Jan", retentionRate: 0.42, customers: 10 }],
      reorderSuggestions: [
        { ingredientId: "i1", ingredient: { name: "Flour", unit: "kg" }, stock: "2", reorderQty: 8 },
      ],
      wasteImpact: { totalQuantity: "4.5", cost: 120 },
    });

    expect(data.clv).toEqual([
      {
        customerId: "c1",
        customer: "Arun",
        visits: "3",
        spent: "450.5",
        lifetimeValue: "450.5",
        lastVisit: undefined,
      },
    ]);
    expect(data.retention).toEqual([
      { period: "Jan", retained: 0.42, customers: 10 },
    ]);
    expect(data.reorder).toEqual([
      {
        ingredientId: "i1",
        ingredient: "Flour",
        unit: "kg",
        currentStock: "2",
        suggestedQty: 8,
        reorderPoint: undefined,
        daysToStockout: undefined,
      },
    ]);
    expect(data.wastage).toEqual({ totalQuantity: "4.5", totalCost: 120, records: 0 });
  });

  it("returns empty panels for unknown payloads", () => {
    expect(normalizeAnalytics(null)).toEqual({
      clv: [],
      retention: [],
      reorder: [],
      wastage: {},
    });
  });

  it("normalizes individual rows defensively", () => {
    expect(normalizeCustomerRow("bad")).toEqual({});
    expect(normalizeRetentionRow({ month: "Feb", rate: "55" })).toMatchObject({
      period: "Feb",
      retained: "55",
    });
    expect(normalizeWastage({ quantity: 3, amount: 90, count: "2" })).toEqual({
      totalQuantity: 3,
      totalCost: 90,
      records: 2,
    });
  });

  it("converts retention ratios to percentages", () => {
    expect(toPercent(0.425)).toBe(42.5);
    expect(toPercent(42.5)).toBe(42.5);
    expect(toPercent("0.1")).toBe(10);
  });

  it("turns reorder alerts into suggestion rows", () => {
    const alert = normalizeReorderAlert({
      id: "a1",
      ingredientId: "i1",
      ingredient: { name: "Rice", unit: "kg" },
      quantity: "1.5",
      minStock: "5",
    });
    expect(alert).not.toBeNull();
    expect(normalizeReorderAlert({})).toBeNull();
    expect(reorderAlertsToRows([alert!])).toEqual([
      {
        ingredientId: "i1",
        ingredient: "Rice",
        unit: "kg",
        currentStock: "1.5",
        reorderPoint: "5",
        suggestedQty: 3.5,
      },
    ]);
  });
});
