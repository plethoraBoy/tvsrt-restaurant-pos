import type {
  AnalyticsData,
  AnalyticsCustomerRow,
  AnalyticsRetentionRow,
  AnalyticsReorderRow,
  AnalyticsWastage,
  ReorderAlertRecord,
} from "./types";
import { localizedBusinessName } from "@/lib/localizedBusinessName";
import { asArray, isRecord, round, toNumber, toText } from "./utils";

function pick<T = unknown>(row: Record<string, unknown>, keys: string[]): T {
  for (const key of keys) {
    if (row[key] !== undefined && row[key] !== null) return row[key] as T;
  }
  return undefined as T;
}

function nestedText(value: unknown, keys: string[]): string {
  return isRecord(value) ? toText(pick(value, keys)) : "";
}

export function normalizeCustomerRow(data: unknown, locale = "en"): AnalyticsCustomerRow {
  if (!isRecord(data)) return {};
  const customer = isRecord(data.customer) ? data.customer : null;
  return {
    customerId: toText(pick(data, ["customerId", "id"]) ?? customer?.id),
    customer:
      toText(pick(data, ["customer", "customerName", "name"])) ||
      localizedBusinessName(customer?.nameTa, customer?.name, locale),
    visits: pick(data, ["visits", "visitCount", "orders", "orderCount"]),
    spent: pick(data, ["spent", "totalSpent", "revenue", "amount"]),
    lifetimeValue: pick(data, [
      "lifetimeValue",
      "clv",
      "value",
      "total",
    ]) ?? pick(data, ["spent", "totalSpent"]),
    lastVisit: pick(data, ["lastVisit", "lastVisitAt", "lastOrderAt"]),
  };
}

export function normalizeRetentionRow(data: unknown): AnalyticsRetentionRow {
  if (!isRecord(data)) return {};
  return {
    period: toText(pick(data, ["period", "label", "cohort", "month", "week"])),
    retained: pick(data, ["retained", "retentionRate", "rate", "percentage", "value"]),
    customers: pick(data, ["customers", "count", "total", "cohortSize"]),
  };
}

export function normalizeReorderRow(data: unknown, locale = "en"): AnalyticsReorderRow {
  if (!isRecord(data)) return {};
  const ingredient = isRecord(data.ingredient) ? data.ingredient : null;
  return {
    ingredientId: toText(pick(data, ["ingredientId", "id"]) ?? ingredient?.id),
    ingredient:
      toText(pick(data, ["ingredient", "ingredientName", "name"])) ||
      localizedBusinessName(ingredient?.nameTa, ingredient?.name, locale),
    unit: toText(pick(data, ["unit"])) || toText(ingredient?.unit),
    currentStock: pick(data, ["currentStock", "stock", "quantityOnHand", "onHand"]),
    suggestedQty: pick(data, [
      "suggestedQty",
      "suggestedOrderQty",
      "recommendedQty",
      "reorderQty",
      "quantity",
    ]),
    reorderPoint: pick(data, ["reorderPoint", "minStock", "minimumStock"]),
    daysToStockout: pick(data, ["daysToStockout", "daysUntilStockout", "daysRemaining"]),
  };
}

/** Values ≤ 1 are treated as ratios; larger values are already percentages. */
export function toPercent(value: unknown): number {
  const numeric = toNumber(value);
  return round(numeric >= 0 && numeric <= 1 ? numeric * 100 : numeric, 1);
}

export function normalizeWastage(data: unknown): AnalyticsWastage {
  if (Array.isArray(data)) {
    const rows = data.filter(isRecord);
    return {
      totalQuantity: round(rows.reduce((sum, row) => sum + toNumber(row.quantity), 0)),
      totalCost: round(rows.reduce((sum, row) => sum + toNumber(row.cost), 0)),
      records: rows.length,
    };
  }
  if (!isRecord(data)) return {};
  return {
    totalQuantity: pick(data, ["totalQuantity", "quantity", "totalWaste", "wastedQuantity"]),
    totalCost: pick(data, ["totalCost", "cost", "wastedCost", "amount", "value"]),
    records: toNumber(pick(data, ["records", "count", "totalRecords"])),
  };
}

/** Analytics endpoints occasionally differ in their top-level key names. */
export function normalizeAnalytics(data: unknown, locale = "en"): AnalyticsData {
  const source = isRecord(data) ? data : {};
  const wastageSource = pick(source, ["wastageImpact", "wasteImpact", "wastage", "waste"]);

  return {
    clv: asArray(pick(source, ["customerLifetimeValue", "clv", "customers", "customerValue"])).map(
      (row) => normalizeCustomerRow(row, locale),
    ),
    retention: asArray(pick(source, ["retention", "retentionTable", "retentionRows"])).map(
      normalizeRetentionRow,
    ),
    reorder: asArray(
      pick(source, ["reorderSuggestions", "reorder", "reorders", "reorderAlerts"]),
    ).map((row) => normalizeReorderRow(row, locale)),
    wastage: normalizeWastage(wastageSource),
  };
}

export function normalizeReorderAlert(data: unknown, locale = "en"): ReorderAlertRecord | null {
  if (!isRecord(data)) return null;
  const id = toText(pick(data, ["id", "ingredientId"]));
  if (!id) return null;
  return {
    id: toText(data.id) || undefined,
    ingredientId: toText(data.ingredientId),
    ingredient: isRecord(data.ingredient)
      ? {
          id: toText(data.ingredient.id),
          name: localizedBusinessName(data.ingredient.nameTa, data.ingredient.name, locale),
          unit: toText(data.ingredient.unit),
        }
      : { name: toText(data.ingredient) },
    quantity: pick(data, ["quantity", "currentStock", "stock", "current"]),
    minStock: pick(data, ["minStock", "reorderPoint"]),
    suggestedQty: pick(data, ["suggestedQty", "suggestedOrderQty"]),
    unit: toText(data.unit) || undefined,
  };
}

export function reorderAlertsToRows(alerts: ReorderAlertRecord[], locale = "en"): AnalyticsReorderRow[] {
  return alerts.map((alert) => ({
    ingredientId: alert.ingredientId,
    ingredient: isRecord(alert.ingredient)
      ? localizedBusinessName(alert.ingredient.nameTa, alert.ingredient.name, locale)
      : nestedText(alert.ingredient, ["name"]),
    unit: nestedText(alert.ingredient, ["unit"]) || toText(alert.unit),
    currentStock: alert.quantity,
    reorderPoint: alert.minStock,
    suggestedQty: toNumber(alert.suggestedQty ?? toNumber(alert.minStock) - toNumber(alert.quantity)),
  }));
}
