import { describe, expect, it } from "vitest";
import { buildReportQuery, previousReportRange } from "../../src/lib/reports/filters";
import { compareSalesReports, formatComparisonDelta } from "../../src/lib/reports/summary";
import type { SalesReport } from "../../src/lib/reports/types";

const baseReport: SalesReport = {
  totalSales: 1200,
  totalOrders: 12,
  avgOrderValue: 100,
  byDay: {},
  topItems: [],
  paymentBreakdown: {},
};

describe("report filters", () => {
  it("builds the immediately preceding inclusive date range", () => {
    expect(previousReportRange("2026-11-15", "2026-11-21")).toEqual({
      from: "2026-11-08",
      to: "2026-11-14",
    });
    expect(previousReportRange("2026-03-01", "2026-03-01")).toEqual({
      from: "2026-02-28",
      to: "2026-02-28",
    });
  });

  it("drops empty filters while keeping pagination and extras", () => {
    expect(
      buildReportQuery(
        { from: "2026-11-01", to: "", branchId: "branch-1", categoryId: "" },
        { page: 2, pageSize: 25, format: undefined }
      )
    ).toEqual({
      from: "2026-11-01",
      branchId: "branch-1",
      page: "2",
      pageSize: "25",
    });
  });

  it("compares current and previous sales summaries", () => {
    const comparison = compareSalesReports(baseReport, {
      ...baseReport,
      totalSales: 1000,
      totalOrders: 10,
      avgOrderValue: 100,
    });
    expect(comparison.sales.delta).toBe(20);
    expect(comparison.orders.delta).toBe(20);
    expect(comparison.averageOrder.delta).toBe(0);
    expect(formatComparisonDelta(20)).toBe("+20.0%");
    expect(formatComparisonDelta(-5.25)).toBe("-5.3%");
  });
});
