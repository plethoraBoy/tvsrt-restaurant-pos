import { describe, expect, it } from "vitest";
import {
  businessSummaryHeadline,
  businessSummaryMetrics,
  formatBusinessDelta,
  type BusinessSummaryReport,
} from "../../src/lib/reports/business-summary";
import { buildReportExportRequest } from "../../src/lib/reports/exports";
import type { ReportFilterState } from "../../src/lib/reports/types";

const report: BusinessSummaryReport = {
  generatedAt: "2026-11-22T10:00:00.000Z",
  period: { from: "2026-11-15", to: "2026-11-21", days: 7 },
  headline: { sales: 1200, orders: 12, buy: 300, sell: 900, payroll: 400, grossMargin: 600 },
  comparison: {
    sales: { current: 1200, previous: 1000, delta: 20 },
    orders: { current: 12, previous: 10, delta: 20 },
    buy: { current: 300, previous: 300, delta: 0 },
    payroll: { current: 400, previous: 500, delta: -20 },
  },
  cart: {
    itemsSold: 30,
    averageItemsPerOrder: 2.5,
    averageBasketValue: 100,
    topVariants: [{ name: "Large", qty: 10, revenue: 400 }],
    topAddons: [{ name: "Extra cheese", qty: 4, revenue: 80 }],
  },
  orders: {
    total: 12,
    pending: 2,
    completed: 9,
    cancelled: 1,
    conversionRate: 45.5,
    byStatus: { COMPLETED: 9 },
    byType: { DINE_IN: 10 },
    byHour: { "19": 6 },
  },
  sales: {
    total: 1200,
    tax: 100,
    discount: 50,
    serviceCharge: 20,
    deliveryCharge: 30,
    refunds: 10,
    netSales: 1150,
    paymentBreakdown: { CASH: 400 },
    topItems: [{ name: "Pizza", qty: 8, revenue: 640 }],
    byDay: { "2026-11-21": 300 },
  },
  staff: {
    headcount: 3,
    monthlyPayroll: 400,
    periodPayroll: 200,
    attendanceHours: 120,
    salesPerStaff: [
      {
        userId: "user-1",
        name: "Anita",
        role: "Waiter",
        orders: 5,
        sales: 500,
        monthlySalary: 200,
        periodSalary: 100,
        attendanceHours: 40,
      },
    ],
  },
  procurement: {
    buyTotal: 300,
    sellTotal: 900,
    grossMargin: 600,
    purchaseOrders: 4,
    receivedOrders: 3,
    pendingOrders: 1,
    byDay: { buy: { "2026-11-21": 100 }, sell: { "2026-11-21": 300 } },
    topSuppliers: [{ name: "Fresh Foods", orders: 4, amount: 300 }],
    topIngredients: [{ name: "Flour", qty: 20, cost: 120 }],
  },
};

const filters: ReportFilterState = {
  from: "2026-11-15",
  to: "2026-11-21",
  branchId: "branch-1",
  categoryId: "",
};

describe("business summary helpers", () => {
  it("exposes every headline KPI with only the comparable deltas", () => {
    const headline = businessSummaryHeadline(report);
    expect(headline.map((item) => item.key)).toEqual([
      "sales",
      "orders",
      "buy",
      "sell",
      "payroll",
      "grossMargin",
    ]);
    expect(headline.find((item) => item.key === "orders")).toEqual({
      key: "orders",
      value: 12,
      comparison: { current: 12, previous: 10, delta: 20 },
      format: "number",
    });
    expect(headline.find((item) => item.key === "grossMargin")).toEqual({
      key: "grossMargin",
      value: 600,
      comparison: undefined,
      format: "money",
    });
    expect(businessSummaryHeadline(undefined).every((item) => item.value === 0)).toBe(true);
  });

  it("formats deltas with the existing report comparison semantics", () => {
    expect(formatBusinessDelta(20)).toBe("+20.0%");
    expect(formatBusinessDelta(-5.25)).toBe("-5.3%");
    expect(formatBusinessDelta(0)).toBe("0.0%");
    expect(formatBusinessDelta(null)).toBe("");
    expect(formatBusinessDelta(undefined)).toBe("");
  });

  it("flattens nested metrics and replaces invalid numbers with zero", () => {
    expect(businessSummaryMetrics(report)).toMatchObject({
      averageBasketValue: 100,
      conversionRate: 45.5,
      monthlyPayroll: 400,
      grossMargin: 600,
      purchaseOrders: 4,
    });
    expect(
      businessSummaryMetrics({
        ...report,
        sales: { ...report.sales, total: Number.NaN },
      }).salesTotal
    ).toBe(0);
    expect(businessSummaryMetrics(undefined).headcount).toBe(0);
  });

  it("tolerates a partial analytics payload without throwing", () => {
    const partial = { generatedAt: report.generatedAt } as BusinessSummaryReport;

    expect(() => businessSummaryHeadline(partial)).not.toThrow();
    expect(businessSummaryHeadline(partial).every((item) => item.comparison === undefined)).toBe(true);
    expect(businessSummaryMetrics(partial).salesTotal).toBe(0);
  });

  it("routes the packed report through the generic summary export path", () => {
    expect(buildReportExportRequest("summary", "xlsx", filters)).toMatchObject({
      path: "/reports/summary/export",
      filename: "summary-report.xlsx",
      params: {
        from: filters.from,
        to: filters.to,
        branchId: filters.branchId,
        format: "xlsx",
      },
    });
  });
});
