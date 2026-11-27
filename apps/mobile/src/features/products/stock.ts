/** Stock view helpers over the existing GET /ingredients/inventory endpoint. */

import { API_ROUTES } from "@restaurant-pos/configuration";

export interface StockRow {
  id: string;
  ingredientId: string;
  name: string;
  unit: string | null;
  quantity: number;
  minStock: number;
  lowStock: boolean;
}

export interface StockClient {
  get<T>(path: string, options?: { signal?: AbortSignal }): Promise<T>;
}

export const STOCK_STALE_TIME = 30_000;

export const stockKeys = {
  all: ["pos", "stock"] as const,
  inventory: (branchId?: string | null) => [...stockKeys.all, "inventory", branchId ?? "all"] as const,
} as const;

type RawRecord = Record<string, unknown>;

function asRecord(value: unknown): RawRecord {
  return typeof value === "object" && value !== null ? (value as RawRecord) : {};
}

function asNumber(value: unknown): number {
  const numeric = typeof value === "string" ? Number(value.trim()) : typeof value === "number" ? value : 0;
  return Number.isFinite(numeric) ? numeric : 0;
}

function rowsFrom(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  const record = asRecord(payload);
  for (const key of ["items", "data", "rows"] as const) {
    if (Array.isArray(record[key])) return record[key] as unknown[];
  }
  return [];
}

export function buildInventoryPath(branchId?: string | null): string {
  return branchId?.trim() ? `${API_ROUTES.inventory}?branchId=${encodeURIComponent(branchId.trim())}` : API_ROUTES.inventory;
}

/** Map one inventory record into a quick-stock row. Stock is quantity, not money. */
export function normalizeStockRow(raw: unknown): StockRow | null {
  const record = asRecord(raw);
  const ingredientId = typeof record.ingredientId === "string" ? record.ingredientId : "";
  const id = typeof record.id === "string" ? record.id : ingredientId;
  if (!id) return null;
  const ingredient = asRecord(record.ingredient);
  const name =
    (typeof ingredient.name === "string" && ingredient.name.trim()) ||
    (typeof record.name === "string" && record.name.trim()) ||
    ingredientId ||
    id;
  const quantity = asNumber(record.quantity);
  const minStock = Math.max(0, asNumber(ingredient.minStock ?? record.minStock));
  return {
    id,
    ingredientId,
    name,
    unit: typeof ingredient.unit === "string" && ingredient.unit.trim() ? ingredient.unit.trim() : null,
    quantity,
    minStock,
    lowStock: minStock > 0 && quantity <= minStock,
  };
}

export async function fetchIngredientStock(
  client: StockClient,
  options: { branchId?: string | null; signal?: AbortSignal } = {},
): Promise<StockRow[]> {
  const payload = await client.get<unknown>(buildInventoryPath(options.branchId), { signal: options.signal });
  return rowsFrom(payload).map(normalizeStockRow).filter((row): row is StockRow => row !== null);
}
