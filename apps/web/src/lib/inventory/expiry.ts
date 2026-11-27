import type { BatchExpiryStatus, ExpiringBatchRecord } from "@/lib/inventory/types";

const DAY_MS = 86_400_000;

function utcDayStart(value: Date): number {
  return Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate());
}

/** Whole days from today to the batch's expiry day, using UTC date-only math. */
export function daysUntilExpiry(expiryDate: string, now: Date = new Date()): number | null {
  const parsed = new Date(expiryDate);
  if (Number.isNaN(parsed.getTime())) return null;
  return Math.round((utcDayStart(parsed) - utcDayStart(now)) / DAY_MS);
}

export function getExpiryStatus(days: number): BatchExpiryStatus {
  if (days < 0) return "expired";
  if (days === 0) return "today";
  return "soon";
}

export interface ExpiryFilter {
  days: number;
  includeExpired: boolean;
}

export function filterExpiringBatches(
  batches: readonly ExpiringBatchRecord[],
  filter: ExpiryFilter,
): ExpiringBatchRecord[] {
  return batches.filter(
    (batch) =>
      batch.daysUntilExpiry <= filter.days &&
      (filter.includeExpired || batch.daysUntilExpiry >= 0),
  );
}

/** Expiring lots are consumed earliest-expiry first, then by batch code. */
export function sortExpiringBatches(
  batches: readonly ExpiringBatchRecord[],
): ExpiringBatchRecord[] {
  return [...batches].sort(
    (a, b) =>
      a.daysUntilExpiry - b.daysUntilExpiry ||
      a.expiryDate.localeCompare(b.expiryDate) ||
      a.batchCode.localeCompare(b.batchCode),
  );
}
