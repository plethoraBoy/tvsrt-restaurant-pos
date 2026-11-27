import type { MetricComparison, SalesComparison, SalesReport } from "./types";

function compare(current: number, previous: number): MetricComparison {
  const delta = previous === 0 ? (current === 0 ? 0 : null) : ((current - previous) / Math.abs(previous)) * 100;
  return { current, previous, delta };
}

export function compareSalesReports(current?: SalesReport, previous?: SalesReport): SalesComparison {
  return {
    sales: compare(current?.totalSales ?? 0, previous?.totalSales ?? 0),
    orders: compare(current?.totalOrders ?? 0, previous?.totalOrders ?? 0),
    averageOrder: compare(current?.avgOrderValue ?? 0, previous?.avgOrderValue ?? 0),
  };
}

export function formatComparisonDelta(delta: number | null): string {
  if (delta === null) return "";
  const rounded = Math.sign(delta) * (Math.round(Math.abs(delta) * 10) / 10);
  return `${rounded > 0 ? "+" : ""}${rounded.toFixed(1)}%`;
}
