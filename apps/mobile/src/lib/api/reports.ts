/**
 * Report mapping for the new Reports screen.
 *
 * The backend returns decimal rupees; every value exposed here is an integer
 * minor unit so charts, totals and tests never do floating-point money maths.
 * The pure mappers are native-free and deliberately easy to unit test.
 */

import { API_ROUTES } from "@restaurant-pos/configuration";
import { decimalToMinor } from "./orders";

export interface ReportFilters {
  from?: string | null;
  to?: string | null;
  branchId?: string | null;
  signal?: AbortSignal;
}

export interface ReportClient {
  get<T>(path: string, options?: { signal?: AbortSignal }): Promise<T>;
}

export interface DashboardSummary {
  salesMinor: number;
  orders: number;
  averageMinor: number;
  pending: number;
  completed: number;
  cancelled: number;
  lowStockCount: number;
  bestSellers: { name: string; qty: number }[];
}

export interface SalesSummary {
  salesMinor: number;
  orders: number;
  averageMinor: number;
  byDay: { day: string; valueMinor: number }[];
  topItems: { name: string; qty: number; revenueMinor: number }[];
  payments: { method: string; valueMinor: number }[];
}

export interface ShiftSummary {
  salesMinor: number;
  orders: number;
  completed: number;
  pending: number;
  cancelled: number;
  cashMinor: number;
  cardMinor: number;
  upiMinor: number;
  otherMinor: number;
}

export const REPORTS_STALE_TIME = 30_000;

export const reportsKeys = {
  all: ["pos", "reports"] as const,
  dashboard: (filters: Pick<ReportFilters, "from" | "to" | "branchId">) =>
    [...reportsKeys.all, "dashboard", filters.from ?? "", filters.to ?? "", filters.branchId ?? ""] as const,
  sales: (filters: Pick<ReportFilters, "from" | "to" | "branchId">) =>
    [...reportsKeys.all, "sales", filters.from ?? "", filters.to ?? "", filters.branchId ?? ""] as const,
} as const;

type RawRecord = Record<string, unknown>;

function asRecord(value: unknown): RawRecord {
  return typeof value === "object" && value !== null ? (value as RawRecord) : {};
}

function asCount(value: unknown): number {
  const numeric = Number(value ?? 0);
  return Number.isFinite(numeric) ? Math.max(0, Math.round(numeric)) : 0;
}

function asName(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function rowsFrom(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  const record = asRecord(payload);
  for (const key of ["items", "data", "rows", "results"] as const) {
    if (Array.isArray(record[key])) return record[key] as unknown[];
  }
  return [];
}

function amountMinor(record: RawRecord, minorKey: string, majorKey: string): number {
  if (record[minorKey] !== undefined) return asCount(record[minorKey]);
  return decimalToMinor(record[majorKey]);
}

function metricEntries(record: RawRecord): { method: string; valueMinor: number }[] {
  return Object.entries(record)
    .map(([method, value]) => ({
      method: method.toUpperCase(),
      valueMinor: Math.max(0, amountMinor({ value }, "valueMinor", "value")),
    }))
    .filter((entry) => entry.valueMinor > 0)
    .sort((a, b) => b.valueMinor - a.valueMinor || a.method.localeCompare(b.method));
}

export function buildReportPath(base: string, filters: Pick<ReportFilters, "from" | "to" | "branchId"> = {}): string {
  const params = new URLSearchParams();
  for (const key of ["from", "to", "branchId"] as const) {
    const value = filters[key]?.trim();
    if (value) params.set(key, value);
  }
  const query = params.toString();
  return query ? `${base}?${query}` : base;
}

/** GET /reports/dashboard -> compact minor-unit summary. */
export function mapDashboardReport(raw: unknown): DashboardSummary {
  const record = asRecord(raw);
  const bestSellers = rowsFrom(record.bestSellers)
    .map(asRecord)
    .map((item, index) => ({
      name: asName(item.name, `Item ${index + 1}`),
      qty: asCount(item.qty ?? item.quantity),
    }))
    .sort((a, b) => b.qty - a.qty)
    .slice(0, 5);

  return {
    salesMinor: Math.max(0, amountMinor(record, "totalSalesMinor", "totalSales")),
    orders: asCount(record.totalOrders),
    averageMinor: Math.max(0, amountMinor(record, "avgOrderValueMinor", "avgOrderValue")),
    pending: asCount(record.pending),
    completed: asCount(record.completed),
    cancelled: asCount(record.cancelled),
    lowStockCount: rowsFrom(record.lowStock).length,
    bestSellers,
  };
}

/** GET /reports/sales -> today's sales, top items and payment mix. */
export function mapSalesReport(raw: unknown): SalesSummary {
  const record = asRecord(raw);
  const byDay = Object.entries(asRecord(record.byDay))
    .map(([day, value]) => ({ day, valueMinor: Math.max(0, amountMinor({ value }, "valueMinor", "value")) }))
    .sort((a, b) => a.day.localeCompare(b.day));
  const topItems = rowsFrom(record.topItems)
    .map(asRecord)
    .map((item, index) => ({
      name: asName(item.name, `Item ${index + 1}`),
      qty: asCount(item.qty ?? item.quantity),
      revenueMinor: Math.max(0, amountMinor(item, "revenueMinor", "revenue")),
    }))
    .sort((a, b) => b.revenueMinor - a.revenueMinor)
    .slice(0, 5);

  return {
    salesMinor: Math.max(0, amountMinor(record, "totalSalesMinor", "totalSales")),
    orders: asCount(record.totalOrders),
    averageMinor: Math.max(0, amountMinor(record, "avgOrderValueMinor", "avgOrderValue")),
    byDay,
    topItems,
    payments: metricEntries(asRecord(record.paymentBreakdown)),
  };
}

/** Combine the two existing reports into the Shift summary card. */
export function buildShiftSummary(dashboard: DashboardSummary, sales: SalesSummary): ShiftSummary {
  const payment = (prefix: string) =>
    sales.payments.filter((entry) => entry.method.startsWith(prefix)).reduce((sum, entry) => sum + entry.valueMinor, 0);
  const cashMinor = payment("CASH");
  const cardMinor = payment("CARD");
  const upiMinor = payment("UPI");
  return {
    salesMinor: sales.salesMinor || dashboard.salesMinor,
    orders: sales.orders || dashboard.orders,
    completed: dashboard.completed,
    pending: dashboard.pending,
    cancelled: dashboard.cancelled,
    cashMinor,
    cardMinor,
    upiMinor,
    otherMinor: Math.max(0, sales.salesMinor - cashMinor - cardMinor - upiMinor),
  };
}

/** Width of a dependency-free View bar, clamped to 4-100%. */
export function barPercent(value: number, max: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0 || value <= 0) return 4;
  return Math.min(100, Math.max(4, Math.round((value / max) * 100)));
}

export async function fetchDashboardReport(client: ReportClient, filters: ReportFilters = {}): Promise<DashboardSummary> {
  const payload = await client.get<unknown>(buildReportPath(API_ROUTES.reports.dashboard, filters), {
    signal: filters.signal,
  });
  return mapDashboardReport(payload);
}

export async function fetchSalesReport(client: ReportClient, filters: ReportFilters = {}): Promise<SalesSummary> {
  const payload = await client.get<unknown>(buildReportPath(API_ROUTES.reports.sales, filters), {
    signal: filters.signal,
  });
  return mapSalesReport(payload);
}
