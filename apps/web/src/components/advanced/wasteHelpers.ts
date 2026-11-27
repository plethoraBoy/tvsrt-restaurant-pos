import type { WasteFilters, WasteForm, WasteImpactRow, WastePayload, WasteRecord } from "./types";
import { asArray, isRecord, round, toNumber, toText } from "./utils";

export function normalizeWasteRecords(data: unknown): WasteRecord[] {
  return asArray(data)
    .filter(isRecord)
    .map((item) => ({
      ...item,
      id: toText(item.id),
      ingredientId: toText(item.ingredientId),
      quantity: item.quantity,
    })) as unknown as WasteRecord[];
}

export const EMPTY_WASTE_FILTERS: WasteFilters = {
  branchId: "",
  ingredientId: "",
  reason: "",
  from: "",
  to: "",
};

export const EMPTY_WASTE_FORM: WasteForm = {
  branchId: "",
  ingredientId: "",
  batchId: "",
  quantity: "",
  reason: "",
};

function dayKey(value: unknown): string {
  const text = toText(value);
  if (!text) return "";
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return text.slice(0, 10);
  return date.toISOString().slice(0, 10);
}

/** Client-side mirror of the server filters so results update immediately. */
export function matchesWasteFilters(record: WasteRecord, filters: WasteFilters): boolean {
  if (filters.branchId && record.branchId !== filters.branchId) return false;
  if (filters.ingredientId && record.ingredientId !== filters.ingredientId) return false;
  if (
    filters.reason &&
    !toText(record.reason).toLowerCase().includes(filters.reason.trim().toLowerCase())
  ) {
    return false;
  }
  const created = dayKey(record.createdAt);
  if (filters.from && (!created || created < filters.from)) return false;
  if (filters.to && (!created || created > filters.to)) return false;
  return true;
}

/** One row per ingredient so the impact of repeated wastage is visible. */
export function buildWasteImpact(records: WasteRecord[]): WasteImpactRow[] {
  const totals = new Map<string, WasteImpactRow>();
  for (const record of records) {
    const ingredientId = toText(record.ingredientId);
    if (!ingredientId) continue;
    const current = totals.get(ingredientId) ?? {
      ingredientId,
      name: toText(record.ingredient?.name) || ingredientId,
      unit: toText(record.ingredient?.unit ?? record.unit),
      quantity: 0,
    };
    current.quantity = round(current.quantity + toNumber(record.quantity));
    if (!current.name || current.name === ingredientId) {
      current.name = toText(record.ingredient?.name) || current.name;
    }
    if (!current.unit) current.unit = toText(record.ingredient?.unit ?? record.unit);
    totals.set(ingredientId, current);
  }
  return [...totals.values()].sort((left, right) =>
    left.name.localeCompare(right.name),
  );
}

export function wasteImpactTotal(records: WasteRecord[]): number {
  return round(records.reduce((sum, record) => sum + toNumber(record.quantity), 0));
}

export function buildWastePayload(form: WasteForm): WastePayload | null {
  const branchId = toText(form.branchId).trim();
  const ingredientId = toText(form.ingredientId).trim();
  const quantity = toNumber(form.quantity);
  const reason = toText(form.reason).trim();
  if (!branchId || !ingredientId || quantity <= 0 || !reason) return null;

  const payload: WastePayload = { branchId, ingredientId, quantity, reason };
  const batchId = toText(form.batchId).trim();
  if (batchId) payload.batchId = batchId;
  return payload;
}

export function wasteInventoryImpact(record: WasteRecord): number {
  const explicit = record.inventoryImpact ?? record.impact;
  return explicit !== undefined && explicit !== null ? toNumber(explicit) : -toNumber(record.quantity);
}
