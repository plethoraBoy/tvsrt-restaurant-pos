import { describe, expect, it } from "vitest";
import { buildStockAlerts, getStockLevel } from "../../src/lib/inventory/lowStock";
import type { IngredientRecord, InventoryRecord } from "../../src/lib/inventory/types";

function ingredient(
  id: string,
  minStock: IngredientRecord["minStock"],
  name: string = id,
): IngredientRecord {
  return { id, name, unit: "kg", minStock };
}

function inventoryRow(
  ingredientId: string,
  quantity: InventoryRecord["quantity"],
): InventoryRecord {
  return { ingredientId, quantity };
}

describe("getStockLevel", () => {
  it("classifies stock against a positive minimum", () => {
    expect(getStockLevel(0, 5)).toBe("out");
    expect(getStockLevel(-1, 5)).toBe("out");
    expect(getStockLevel(4.99, 5)).toBe("low");
    expect(getStockLevel(5, 5)).toBe("ok");
    expect(getStockLevel(10, 5)).toBe("ok");
  });

  it("does not alert when no minimum is configured", () => {
    expect(getStockLevel(0, 0)).toBe("ok");
    expect(getStockLevel(0, -2)).toBe("ok");
  });
});

describe("buildStockAlerts", () => {
  it("joins decimal inventory strings with ingredient minimums", () => {
    const alerts = buildStockAlerts(
      [ingredient("flour", "10"), ingredient("sugar", "2"), ingredient("salt", "0")],
      [inventoryRow("flour", "4.5"), inventoryRow("sugar", "2")],
    );

    expect(alerts).toEqual([
      {
        ingredientId: "flour",
        name: "flour",
        unit: "kg",
        quantity: 4.5,
        minStock: 10,
        level: "low",
        hasInventoryRecord: true,
      },
      {
        ingredientId: "salt",
        name: "salt",
        unit: "kg",
        quantity: 0,
        minStock: 0,
        level: "ok",
        hasInventoryRecord: false,
      },
      {
        ingredientId: "sugar",
        name: "sugar",
        unit: "kg",
        quantity: 2,
        minStock: 2,
        level: "ok",
        hasInventoryRecord: true,
      },
    ]);
  });

  it("treats a missing inventory row as out of stock only when a minimum exists", () => {
    const alerts = buildStockAlerts(
      [ingredient("rice", 3), ingredient("pepper", 0)],
      [],
    );

    expect(alerts.map((alert) => alert.level)).toEqual(["out", "ok"]);
    expect(alerts[0]?.hasInventoryRecord).toBe(false);
  });

  it("filters by level and orders by severity then name", () => {
    const ingredients = [
      ingredient("z-flour", 5, "z-flour"),
      ingredient("a-rice", 5, "a-rice"),
      ingredient("m-sugar", 5, "m-sugar"),
    ];
    const inventory = [
      inventoryRow("z-flour", 0),
      inventoryRow("a-rice", 2),
      inventoryRow("m-sugar", 9),
    ];

    expect(buildStockAlerts(ingredients, inventory).map((alert) => alert.ingredientId)).toEqual([
      "z-flour",
      "a-rice",
      "m-sugar",
    ]);
    expect(
      buildStockAlerts(ingredients, inventory, "low").map((alert) => alert.ingredientId),
    ).toEqual(["a-rice"]);
    expect(buildStockAlerts(ingredients, inventory, "ok")).toHaveLength(1);
  });
});
