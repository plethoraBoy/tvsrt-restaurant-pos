import { describe, expect, it } from "vitest";
import {
  daysUntilExpiry,
  filterExpiringBatches,
  getExpiryStatus,
  sortExpiringBatches,
} from "../../src/lib/inventory/expiry";
import type { ExpiringBatchRecord } from "../../src/lib/inventory/types";

const NOW = new Date("2026-11-21T23:30:00.000Z");

function batch(id: string, days: number): ExpiringBatchRecord {
  return {
    id,
    batchCode: id,
    branchId: "branch-1",
    ingredientId: "ing-1",
    ingredient: { id: "ing-1", name: "Rice", unit: "kg" },
    quantity: "1.000",
    expiryDate: new Date(NOW.getTime() + days * 86_400_000).toISOString(),
    daysUntilExpiry: days,
    expiryStatus: getExpiryStatus(days),
  };
}

describe("daysUntilExpiry", () => {
  it("counts whole UTC days regardless of the current time of day", () => {
    expect(daysUntilExpiry("2026-11-23T00:00:00.000Z", NOW)).toBe(2);
    expect(daysUntilExpiry("2026-11-21T00:00:00.000Z", NOW)).toBe(0);
    expect(daysUntilExpiry("2026-11-20T00:00:00.000Z", NOW)).toBe(-1);
  });

  it("returns null for an unparseable date", () => {
    expect(daysUntilExpiry("not-a-date", NOW)).toBeNull();
  });
});

describe("getExpiryStatus", () => {
  it("classifies expired, today and upcoming batches", () => {
    expect(getExpiryStatus(-1)).toBe("expired");
    expect(getExpiryStatus(0)).toBe("today");
    expect(getExpiryStatus(5)).toBe("soon");
  });
});

describe("expiry filters", () => {
  const batches = [batch("late", 12), batch("today", 0), batch("expired", -2), batch("soon", 3)];

  it("filters by window and keeps expired rows only when requested", () => {
    const active = filterExpiringBatches(batches, { days: 7, includeExpired: false });
    expect(active.map((row) => row.id)).toEqual(["today", "soon"]);

    const withExpired = filterExpiringBatches(batches, { days: 7, includeExpired: true });
    expect(withExpired.map((row) => row.id)).toEqual(["today", "expired", "soon"]);
  });

  it("sorts by soonest expiry then batch code", () => {
    expect(sortExpiringBatches(batches).map((row) => row.id)).toEqual([
      "expired",
      "today",
      "soon",
      "late",
    ]);
  });
});
