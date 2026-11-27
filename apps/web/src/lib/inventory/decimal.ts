import type { DecimalLike } from "@/lib/inventory/types";

export function hasDecimalValue(value: DecimalLike): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === "string") return value.trim().length > 0;
  return Number.isFinite(value);
}

export function toDecimalNumber(value: DecimalLike): number {
  if (!hasDecimalValue(value)) return 0;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}
