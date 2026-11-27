import { toDecimalNumber } from "@/lib/inventory/decimal";
import type { PurchaseOrderItemRecord, PurchaseOrderRecord } from "@/lib/inventory/types";

const RECEIPT_MARKER_STORAGE_KEY = "pos_inventory_receipts_v1";
const RECEIPT_MARKERS_EVENT = "pos_inventory_receipts_change";

let fallbackMarkers: Set<string> = new Set<string>();

export type ReceiveFailureReason =
  | "missing-branch"
  | "no-order"
  | "no-lines"
  | "invalid-quantity"
  | "api-error";

export type ReceiveOutcome =
  | { kind: "success"; lineCount: number; quantity: number }
  | { kind: "skipped"; reason: "already-received" }
  | { kind: "failure"; reason: ReceiveFailureReason; detail?: string };

export interface ReceiveLine {
  ingredientId: string;
  quantity: number;
}

export type ReceiveLineBuildResult =
  | { ok: true; lines: ReceiveLine[] }
  | { ok: false; reason: "no-lines" | "invalid-quantity"; detail?: string };

export function receiptMarkerKey(branchId: string, purchaseOrderId: string): string {
  return `${branchId}:${purchaseOrderId}`;
}

export function defaultReceiveQuantity(item: PurchaseOrderItemRecord): number {
  const remaining = toDecimalNumber(item.quantity) - toDecimalNumber(item.receivedQty);
  return remaining > 0 ? remaining : 0;
}

export function buildReceiveLines(
  order: PurchaseOrderRecord,
  drafts: Readonly<Record<string, string>>,
): ReceiveLineBuildResult {
  const lines: ReceiveLine[] = [];

  for (const item of order.items ?? []) {
    const defaultQuantity = defaultReceiveQuantity(item);
    const raw = drafts[item.id];
    const quantity = raw === undefined ? defaultQuantity : Number(raw);

    if (!Number.isFinite(quantity) || quantity <= 0) continue;
    if (quantity > defaultQuantity) {
      return {
        ok: false,
        reason: "invalid-quantity",
        detail: item.ingredient?.name ?? item.ingredientId,
      };
    }

    lines.push({ ingredientId: item.ingredientId, quantity });
  }

  return lines.length > 0 ? { ok: true, lines } : { ok: false, reason: "no-lines" };
}

export function parseReceiptMarkers(raw: string | null): Set<string> {
  if (!raw) return new Set<string>();

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set<string>();
    return new Set(parsed.filter((entry): entry is string => typeof entry === "string"));
  } catch {
    return new Set<string>();
  }
}

export function receiptMarkersSnapshot(): string {
  if (typeof window === "undefined") return "";
  const fallback = fallbackMarkers.size > 0 ? JSON.stringify([...fallbackMarkers]) : "";
  try {
    return window.localStorage.getItem(RECEIPT_MARKER_STORAGE_KEY) ?? fallback;
  } catch {
    return fallback;
  }
}

export function serverReceiptMarkersSnapshot(): string {
  return "";
}

export function subscribeToReceiptMarkers(listener: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;

  window.addEventListener("storage", listener);
  window.addEventListener(RECEIPT_MARKERS_EVENT, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(RECEIPT_MARKERS_EVENT, listener);
  };
}

export function addReceiptMarker(marker: string): Set<string> {
  const next = parseReceiptMarkers(receiptMarkersSnapshot());
  next.add(marker);
  fallbackMarkers = new Set(next);

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(RECEIPT_MARKER_STORAGE_KEY, JSON.stringify([...next]));
    } catch {
      // Storage can be unavailable (private mode); the in-memory snapshot still blocks a second receive.
    }
    window.dispatchEvent(new Event(RECEIPT_MARKERS_EVENT));
  }

  return next;
}
