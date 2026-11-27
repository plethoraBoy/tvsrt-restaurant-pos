import { describe, expect, it } from "vitest";
import { summarizeSupplierPerformance } from "../../src/lib/inventory/supplierSummary";
import type { PurchaseOrderRecord, SupplierRecord } from "../../src/lib/inventory/types";

function order(id: string, overrides: Partial<PurchaseOrderRecord> = {}): PurchaseOrderRecord {
  return { id, ...overrides };
}

const suppliers: SupplierRecord[] = [
  { id: "supplier-a", name: "Supplier A" },
  { id: "supplier-b", name: "Supplier B" },
];

describe("summarizeSupplierPerformance", () => {
  it("groups purchase orders by supplier and counts lines", () => {
    const summaries = summarizeSupplierPerformance(
      [
        order("po-1", {
          supplierId: "supplier-a",
          items: [
            { id: "line-1", ingredientId: "flour", quantity: 2, unitCost: 10 },
            { id: "line-2", ingredientId: "sugar", quantity: 1, unitCost: 5 },
          ],
        }),
        order("po-2", {
          supplier: { id: "supplier-a", name: "Supplier A" },
          items: [{ id: "line-3", ingredientId: "rice", quantity: 3, unitCost: 4 }],
        }),
        order("po-3", {
          supplierId: "supplier-b",
          items: [{ id: "line-4", ingredientId: "salt", quantity: 1, unitCost: 2 }],
        }),
      ],
      suppliers,
    );

    expect(summaries).toEqual([
      {
        supplierId: "supplier-a",
        supplierName: "Supplier A",
        orderCount: 2,
        lineCount: 3,
        totalValue: 37,
      },
      {
        supplierId: "supplier-b",
        supplierName: "Supplier B",
        orderCount: 1,
        lineCount: 1,
        totalValue: 2,
      },
    ]);
  });

  it("prefers an explicit order total and otherwise uses complete line values", () => {
    const summaries = summarizeSupplierPerformance([
      order("po-1", {
        supplierId: "supplier-a",
        total: "120.50",
        items: [{ id: "line-1", ingredientId: "flour", quantity: 2, unitCost: 10 }],
      }),
      order("po-2", {
        supplierId: "supplier-a",
        items: [
          { id: "line-2", ingredientId: "rice", quantity: 2, unitCost: "10.25" },
          { id: "line-3", ingredientId: "sugar", quantity: 4, unitCost: null },
        ],
      }),
    ]);

    expect(summaries).toHaveLength(1);
    expect(summaries[0]?.orderCount).toBe(2);
    expect(summaries[0]?.lineCount).toBe(3);
    expect(summaries[0]?.totalValue).toBeCloseTo(141);
  });

  it("omits totals when no value is present and skips orders without a supplier", () => {
    const summaries = summarizeSupplierPerformance([
      order("po-1", {
        supplierId: "supplier-b",
        items: [{ id: "line-1", ingredientId: "flour", quantity: 2, unitCost: undefined }],
      }),
      order("po-2", {
        items: [{ id: "line-2", ingredientId: "flour", quantity: 1, unitCost: 10 }],
      }),
      order("po-3", {
        supplierId: "supplier-unknown",
        total: 0,
        items: [],
      }),
    ], suppliers);

    expect(summaries).toEqual([
      {
        supplierId: "supplier-b",
        supplierName: "Supplier B",
        orderCount: 1,
        lineCount: 1,
        totalValue: undefined,
      },
      {
        supplierId: "supplier-unknown",
        supplierName: undefined,
        orderCount: 1,
        lineCount: 0,
        totalValue: 0,
      },
    ]);
  });
});
