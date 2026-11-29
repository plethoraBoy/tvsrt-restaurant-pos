import { formatComparisonDelta } from "./summary";
import type { MetricComparison } from "./types";

export interface BusinessSummaryNamedMetric {
  name: string;
  qty: number;
  revenue: number;
}

export interface BusinessSummaryPeriod {
  from: string | null;
  to: string | null;
  days: number;
}

export interface BusinessSummaryComparison {
  sales: MetricComparison;
  orders: MetricComparison;
  buy: MetricComparison;
  payroll: MetricComparison;
}

export interface BusinessSummaryCart {
  itemsSold: number;
  averageItemsPerOrder: number;
  averageBasketValue: number;
  topVariants: BusinessSummaryNamedMetric[];
  topAddons: BusinessSummaryNamedMetric[];
}

export interface BusinessSummaryOrders {
  total: number;
  pending: number;
  completed: number;
  cancelled: number;
  conversionRate: number;
  byStatus: Record<string, number>;
  byType: Record<string, number>;
  byHour: Record<string, number>;
}

export interface BusinessSummarySales {
  total: number;
  tax: number;
  discount: number;
  serviceCharge: number;
  deliveryCharge: number;
  refunds: number;
  netSales: number;
  paymentBreakdown: Record<string, number>;
  topItems: BusinessSummaryNamedMetric[];
  byDay: Record<string, number>;
}

export interface BusinessSummaryStaffSale {
  userId: string;
  name: string;
  role: string;
  orders: number;
  sales: number;
  monthlySalary: number;
  periodSalary: number;
  attendanceHours: number;
}

export interface BusinessSummaryStaff {
  headcount: number;
  monthlyPayroll: number;
  periodPayroll: number;
  attendanceHours: number;
  salesPerStaff: BusinessSummaryStaffSale[];
}

export interface BusinessSummaryProcurement {
  buyTotal: number;
  sellTotal: number;
  grossMargin: number;
  purchaseOrders: number;
  receivedOrders: number;
  pendingOrders: number;
  byDay: {
    buy: Record<string, number>;
    sell: Record<string, number>;
  };
  topSuppliers: Array<{ name: string; orders: number; amount: number }>;
  topIngredients: Array<{ name: string; qty: number; cost: number }>;
}

export interface BusinessSummaryReport {
  generatedAt: string;
  period: BusinessSummaryPeriod;
  headline: {
    sales: number;
    orders: number;
    buy: number;
    sell: number;
    payroll: number;
    grossMargin: number;
  };
  comparison: BusinessSummaryComparison;
  cart: BusinessSummaryCart;
  orders: BusinessSummaryOrders;
  sales: BusinessSummarySales;
  staff: BusinessSummaryStaff;
  procurement: BusinessSummaryProcurement;
}

export type BusinessSummaryHeadlineKey = keyof BusinessSummaryReport["headline"];

export interface BusinessSummaryHeadlineMetric {
  key: BusinessSummaryHeadlineKey;
  value: number;
  comparison: MetricComparison | undefined;
  format: "money" | "number";
}

const HEADLINE_KEYS: BusinessSummaryHeadlineKey[] = [
  "sales",
  "orders",
  "buy",
  "sell",
  "payroll",
  "grossMargin",
];

const HEADLINE_NUMBER_KEYS: BusinessSummaryHeadlineKey[] = ["orders"];

function asNumber(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Null means there is no comparable previous period, matching report comparison semantics. */
export function formatBusinessDelta(delta: number | null | undefined): string {
  if (delta === undefined) return "";
  return formatComparisonDelta(delta);
}

export function businessSummaryHeadline(
  report: BusinessSummaryReport | undefined
): BusinessSummaryHeadlineMetric[] {
  const comparisons: Partial<Record<BusinessSummaryHeadlineKey, MetricComparison>> = report
    ? {
        sales: report.comparison?.sales,
        orders: report.comparison?.orders,
        buy: report.comparison?.buy,
        payroll: report.comparison?.payroll,
      }
    : {};

  return HEADLINE_KEYS.map((key) => ({
    key,
    value: asNumber(report?.headline?.[key]),
    comparison: comparisons[key],
    format: HEADLINE_NUMBER_KEYS.includes(key) ? "number" : "money",
  }));
}

export interface BusinessSummaryMetrics {
  itemsSold: number;
  averageItemsPerOrder: number;
  averageBasketValue: number;
  ordersTotal: number;
  pending: number;
  completed: number;
  cancelled: number;
  conversionRate: number;
  salesTotal: number;
  tax: number;
  discount: number;
  serviceCharge: number;
  deliveryCharge: number;
  refunds: number;
  netSales: number;
  headcount: number;
  monthlyPayroll: number;
  periodPayroll: number;
  attendanceHours: number;
  buyTotal: number;
  sellTotal: number;
  grossMargin: number;
  purchaseOrders: number;
  receivedOrders: number;
  pendingOrders: number;
}

/** Flattens the nested report into finite numbers, so the UI never renders NaN. */
export function businessSummaryMetrics(report?: BusinessSummaryReport): BusinessSummaryMetrics {
  return {
    itemsSold: asNumber(report?.cart?.itemsSold),
    averageItemsPerOrder: asNumber(report?.cart?.averageItemsPerOrder),
    averageBasketValue: asNumber(report?.cart?.averageBasketValue),
    ordersTotal: asNumber(report?.orders?.total),
    pending: asNumber(report?.orders?.pending),
    completed: asNumber(report?.orders?.completed),
    cancelled: asNumber(report?.orders?.cancelled),
    conversionRate: asNumber(report?.orders?.conversionRate),
    salesTotal: asNumber(report?.sales?.total),
    tax: asNumber(report?.sales?.tax),
    discount: asNumber(report?.sales?.discount),
    serviceCharge: asNumber(report?.sales?.serviceCharge),
    deliveryCharge: asNumber(report?.sales?.deliveryCharge),
    refunds: asNumber(report?.sales?.refunds),
    netSales: asNumber(report?.sales?.netSales),
    headcount: asNumber(report?.staff?.headcount),
    monthlyPayroll: asNumber(report?.staff?.monthlyPayroll),
    periodPayroll: asNumber(report?.staff?.periodPayroll),
    attendanceHours: asNumber(report?.staff?.attendanceHours),
    buyTotal: asNumber(report?.procurement?.buyTotal),
    sellTotal: asNumber(report?.procurement?.sellTotal),
    grossMargin: asNumber(report?.procurement?.grossMargin),
    purchaseOrders: asNumber(report?.procurement?.purchaseOrders),
    receivedOrders: asNumber(report?.procurement?.receivedOrders),
    pendingOrders: asNumber(report?.procurement?.pendingOrders),
  };
}
