import { toDecimalNumber } from "@/lib/inventory/decimal";
import type { IngredientRecord, InventoryRecord } from "@/lib/inventory/types";

export type StockLevel = "out" | "low" | "ok";
export type StockFilter = StockLevel | "all";

export const STOCK_FILTERS: readonly StockFilter[] = ["all", "out", "low", "ok"];

export interface StockAlert {
  ingredientId: string;
  name: string;
  unit: string;
  quantity: number;
  minStock: number;
  level: StockLevel;
  hasInventoryRecord: boolean;
}

export function getStockLevel(quantity: number, minStock: number): StockLevel {
  if (!Number.isFinite(minStock) || minStock <= 0) return "ok";
  if (!Number.isFinite(quantity) || quantity <= 0) return "out";
  return quantity < minStock ? "low" : "ok";
}

export function buildStockAlerts(
  ingredients: readonly IngredientRecord[],
  inventory: readonly InventoryRecord[],
  filter: StockFilter = "all",
): StockAlert[] {
  const quantities = new Map<string, number>();
  for (const row of inventory) {
    if (!quantities.has(row.ingredientId)) {
      quantities.set(row.ingredientId, toDecimalNumber(row.quantity));
    }
  }

  const severity: Record<StockLevel, number> = { out: 0, low: 1, ok: 2 };

  return ingredients
    .map((ingredient) => {
      const hasInventoryRecord = quantities.has(ingredient.id);
      const quantity = quantities.get(ingredient.id) ?? 0;
      const minStock = toDecimalNumber(ingredient.minStock);

      return {
        ingredientId: ingredient.id,
        name: ingredient.name,
        unit: ingredient.unit,
        quantity,
        minStock,
        level: getStockLevel(quantity, minStock),
        hasInventoryRecord,
      };
    })
    .filter((alert) => filter === "all" || alert.level === filter)
    .sort((a, b) => severity[a.level] - severity[b.level] || a.name.localeCompare(b.name));
}
