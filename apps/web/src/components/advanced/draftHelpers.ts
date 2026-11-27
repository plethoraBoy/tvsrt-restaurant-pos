import type { DraftSummary, PosDraftRecord } from "./types";
import { localizedBusinessName } from "@/lib/localizedBusinessName";
import { asArray, isRecord, toNumber, toText } from "./utils";

export function getDraftKey(draft: PosDraftRecord): string {
  return toText(draft.key ?? draft.idempotencyKey ?? draft.id).trim();
}

export function getDraftPayload(draft: PosDraftRecord): unknown {
  return draft.payload ?? draft.data ?? draft.snapshot;
}

export function draftTime(draft: PosDraftRecord): number {
  const value = draft.updatedAt ?? draft.createdAt;
  if (typeof value === "number") return value;
  const time = new Date(toText(value)).getTime();
  return Number.isNaN(time) ? 0 : time;
}

function lineName(line: unknown, locale: string): string {
  if (!isRecord(line)) return "";
  const menuItem = isRecord(line.menuItem) ? line.menuItem : null;
  return (
    localizedBusinessName(menuItem?.nameTa, menuItem?.name, locale) ||
    toText(line.menuItemName ?? line.name ?? line.itemName)
  ).trim();
}

/** Summarises either a POS snapshot (`lines`) or a generic cart (`items`). */
export function summarizeDraftPayload(payload: unknown, locale = "en"): DraftSummary {
  if (!isRecord(payload)) return { itemCount: 0, quantity: 0, notes: "", orderType: "", preview: "" };

  const rawLines = Array.isArray(payload.lines)
    ? payload.lines
    : Array.isArray(payload.items)
      ? payload.items
      : [];
  const lines = rawLines.filter(isRecord);
  const names = lines.map((line) => lineName(line, locale)).filter(Boolean);
  const quantity = lines.reduce((sum, line) => sum + toNumber(line.quantity), 0);

  return {
    itemCount: lines.length,
    quantity,
    notes: toText(payload.notes),
    orderType: toText(payload.orderType),
    preview: names.slice(0, 3).join(", ") || (lines.length ? "" : toText(payload.label)),
  };
}

export function normalizePosDrafts(data: unknown): PosDraftRecord[] {
  return asArray(data)
    .filter(isRecord)
    .map((item) => ({
      key: toText(item.key ?? item.idempotencyKey ?? item.id) || undefined,
      id: toText(item.id) || undefined,
      idempotencyKey: toText(item.idempotencyKey) || undefined,
      branchId: toText(item.branchId) || undefined,
      deviceId: toText(item.deviceId) || undefined,
      status: toText(item.status) || undefined,
      payload: item.payload,
      data: item.data,
      snapshot: item.snapshot,
      createdAt: (item.createdAt as PosDraftRecord["createdAt"]) ?? null,
      updatedAt: (item.updatedAt as PosDraftRecord["updatedAt"]) ?? null,
    }))
    .sort((left, right) => draftTime(right) - draftTime(left));
}
