import { describe, expect, it } from "vitest";
import {
  buildBarcodeIndex,
  countItemsByCategory,
  findMenuItemIdByCode,
  matchesMenuQuery,
} from "@/lib/pos/catalogSearch";

describe("POS catalogue search helpers", () => {
  it("matches SKU and barcode case-insensitively without contacting an API", () => {
    const index = buildBarcodeIndex([
      { id: "item-1", sku: " DOSA-01 ", barcode: "8901000001" },
      { id: "item-2", barcode: "8901000002" },
    ]);
    expect(findMenuItemIdByCode(index, "dosa-01")).toBe("item-1");
    expect(findMenuItemIdByCode(index, " 8901000002 ")).toBe("item-2");
    expect(findMenuItemIdByCode(index, "missing")).toBeUndefined();
    expect(findMenuItemIdByCode(index, "  ")).toBeUndefined();
  });

  it("matches variant SKUs to the parent menu item", () => {
    const index = buildBarcodeIndex([
      {
        id: "item-3",
        variants: [
          { sku: "DOSA-LARGE", available: true },
          { sku: "DOSA-SMALL", available: false },
        ],
      },
    ]);
    expect(findMenuItemIdByCode(index, "dosa-large")).toBe("item-3");
    expect(findMenuItemIdByCode(index, "DOSA-SMALL")).toBe("item-3");
  });

  it("counts items per category for the active text query", () => {
    const items = [
      { categoryId: "cat-1", name: "Dosa", description: "Crisp" },
      { categoryId: "cat-1", name: "Idli", description: "Soft" },
      { categoryId: "cat-2", name: "Tea", description: "Hot" },
      { name: "Water", description: "Cold" },
    ];
    const counts = countItemsByCategory(items, ["cat-1", "cat-2"], "dosa");
    expect(counts.all).toBe(1);
    expect(counts.byCategory["cat-1"]).toBe(1);
    expect(counts.byCategory["cat-2"]).toBe(0);
    expect(counts.uncategorized).toBe(0);
  });

  it("filters on localized name and description", () => {
    expect(
      matchesMenuQuery({ name: "Dosa", nameTa: "தோசை", description: "Crisp" }, "தோசை"),
    ).toBe(true);
    expect(matchesMenuQuery({ name: "Dosa", description: "Crisp" }, "sweets")).toBe(false);
  });
});
