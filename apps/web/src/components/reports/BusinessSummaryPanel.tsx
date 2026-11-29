"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge, Button } from "@restaurant-pos/ui";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/PageStates";
import { useDateTime, useMoney } from "@/lib/format";
import {
  businessSummaryHeadline,
  businessSummaryMetrics,
  formatBusinessDelta,
  type BusinessSummaryNamedMetric,
  type BusinessSummaryReport,
} from "@/lib/reports/business-summary";

interface BusinessSummaryPanelProps {
  data?: BusinessSummaryReport;
  loading?: boolean;
  error?: unknown;
  onViewRecords: () => void;
}

interface CompactRow {
  key: string;
  label: string;
  value: string;
}

function MetricBox({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-[var(--radius-md)] border border-line bg-surface p-3">
      <div className="eyebrow">{label}</div>
      <div className="mt-1 text-base font-semibold tabular-nums text-foreground">{value}</div>
    </div>
  );
}

function CompactList({ rows, emptyLabel }: { rows: CompactRow[]; emptyLabel: string }) {
  if (rows.length === 0) {
    return <p className="py-2 text-sm text-muted">{emptyLabel}</p>;
  }

  return (
    <ul className="divide-y divide-line text-sm">
      {rows.map((row) => (
        <li key={row.key} className="flex items-center justify-between gap-2 py-2">
          <span className="min-w-0 truncate text-foreground">{row.label}</span>
          <Badge tone="info" className="shrink-0 tabular-nums">{row.value}</Badge>
        </li>
      ))}
    </ul>
  );
}

function ChartBlock({
  label,
  data,
  xKey,
  bars,
}: {
  label: string;
  data: Array<Record<string, string | number>>;
  xKey: string;
  bars: Array<{ dataKey: string; name: string; fill: string }>;
}) {
  if (data.length === 0) return null;

  return (
    <div>
      <h4 className="eyebrow mb-2">{label}</h4>
      <div
        role="img"
        aria-label={label}
        className="rounded-[var(--radius-md)] border border-line bg-surface p-2"
      >
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey={xKey} tick={{ fontSize: 10 }} />
            <YAxis tick={{ fontSize: 10 }} />
            <Tooltip />
            {bars.length > 1 ? <Legend /> : null}
            {bars.map((bar) => (
              <Bar
                key={bar.dataKey}
                dataKey={bar.dataKey}
                name={bar.name}
                fill={bar.fill}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function namedMetricRows(
  items: BusinessSummaryNamedMetric[],
  qtyLabel: string,
  revenueLabel: string,
  money: (value: number) => string
): CompactRow[] {
  return items.map((item, index) => ({
    key: `${item.name}-${index}`,
    label: item.name,
    value: `${item.qty} ${qtyLabel} · ${revenueLabel} ${money(item.revenue)}`,
  }));
}

function sortedEntries(source: Record<string, number> | undefined): Array<[string, number]> {
  return Object.entries(source ?? {}).map(([key, value]) => [key, Number(value) || 0]);
}

export default function BusinessSummaryPanel({
  data,
  loading = false,
  error,
  onViewRecords,
}: BusinessSummaryPanelProps) {
  const t = useTranslations();
  const money = useMoney();
  const dateTime = useDateTime();
  const hasError = Boolean(error);
  const showData = !loading && !hasError && Boolean(data);

  const generatedAt = data?.generatedAt && !Number.isNaN(Date.parse(data.generatedAt))
    ? dateTime(data.generatedAt)
    : "";

  const headline = businessSummaryHeadline(data);
  const metrics = businessSummaryMetrics(data);
  const topVariants = data?.cart?.topVariants ?? [];
  const topAddons = data?.cart?.topAddons ?? [];
  const ordersByStatus = data?.orders?.byStatus;
  const ordersByType = data?.orders?.byType;
  const topItems = data?.sales?.topItems ?? [];
  const paymentBreakdown = data?.sales?.paymentBreakdown;
  const salesPerStaff = data?.staff?.salesPerStaff ?? [];
  const topSuppliers = data?.procurement?.topSuppliers ?? [];
  const topIngredients = data?.procurement?.topIngredients ?? [];

  const salesByDay = sortedEntries(data?.sales?.byDay)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([date, value]) => ({ date, sales: value }));

  const buyByDay = new Map(sortedEntries(data?.procurement?.byDay?.buy));
  const sellByDay = new Map(sortedEntries(data?.procurement?.byDay?.sell));
  const procurementByDay = [...new Set([...buyByDay.keys(), ...sellByDay.keys()])]
    .sort((left, right) => left.localeCompare(right))
    .map((date) => ({ date, buy: buyByDay.get(date) ?? 0, sell: sellByDay.get(date) ?? 0 }));

  const ordersByHour = sortedEntries(data?.orders?.byHour)
    .sort(([left], [right]) => Number(left) - Number(right))
    .map(([hour, orders]) => ({ hour, orders }));

  return (
    <section className="space-y-4" aria-labelledby="business-summary-title">
      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 id="business-summary-title" className="section-title">
            {t("reports.businessSummary.title")}
          </h2>
          <p className="field-help">{t("reports.businessSummary.subtitle")}</p>
          {generatedAt ? (
            <p className="field-help tabular-nums">
              {t("reports.businessSummary.generatedAt", { value: generatedAt })}
            </p>
          ) : null}
        </div>
        <Button type="button" variant="outline" onClick={onViewRecords}>
          {t("reports.businessSummary.viewRecords")}
        </Button>
      </div>

      {loading ? <LoadingState label={t("common.states.loading")} /> : null}
      {!loading && hasError ? <ErrorState label={t("common.states.error")} /> : null}
      {!loading && !hasError && !data ? (
        <EmptyState label={t("reports.businessSummary.empty")} />
      ) : null}

      {showData && data ? (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            {headline.map((item) => {
              const delta = item.comparison?.delta;
              const deltaText = formatBusinessDelta(delta);
              return (
                <div key={item.key} className="stat-card">
                  <div className="eyebrow">{t(`reports.businessSummary.kpi.${item.key}`)}</div>
                  <div className="metric-value">
                    {item.format === "money" ? money(item.value) : item.value}
                  </div>
                  <div className="mt-1 text-xs tabular-nums">
                    {delta === null || delta === undefined || deltaText === "" ? (
                      <span className="text-muted">
                        {t("reports.businessSummary.comparison.noComparison")}
                      </span>
                    ) : (
                      <span className={delta < 0 ? "text-danger" : "text-success"}>
                        {deltaText}{" "}
                        <span className="text-muted">
                          {t("reports.businessSummary.comparison.change")}
                        </span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <section className="panel" aria-label={t("reports.businessSummary.sections.cart")}>
            <div className="panel-header">
              <h3 className="section-title">{t("reports.businessSummary.sections.cart")}</h3>
            </div>
            <div className="panel-body space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <MetricBox
                  label={t("reports.businessSummary.cart.itemsSold")}
                  value={metrics.itemsSold}
                />
                <MetricBox
                  label={t("reports.businessSummary.cart.averageItemsPerOrder")}
                  value={metrics.averageItemsPerOrder}
                />
                <MetricBox
                  label={t("reports.businessSummary.cart.averageBasketValue")}
                  value={money(metrics.averageBasketValue)}
                />
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                <div>
                  <h4 className="eyebrow mb-2">{t("reports.businessSummary.cart.topVariants")}</h4>
                  <CompactList
                    rows={namedMetricRows(
                      topVariants,
                      t("reports.businessSummary.tables.qty"),
                      t("reports.businessSummary.tables.revenue"),
                      money
                    )}
                    emptyLabel={t("reports.businessSummary.cart.empty")}
                  />
                </div>
                <div>
                  <h4 className="eyebrow mb-2">{t("reports.businessSummary.cart.topAddons")}</h4>
                  <CompactList
                    rows={namedMetricRows(
                      topAddons,
                      t("reports.businessSummary.tables.qty"),
                      t("reports.businessSummary.tables.revenue"),
                      money
                    )}
                    emptyLabel={t("reports.businessSummary.cart.empty")}
                  />
                </div>
              </div>
            </div>
          </section>

          <section className="panel" aria-label={t("reports.businessSummary.sections.orders")}>
            <div className="panel-header">
              <h3 className="section-title">{t("reports.businessSummary.sections.orders")}</h3>
            </div>
            <div className="panel-body space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                <MetricBox
                  label={t("reports.businessSummary.orders.total")}
                  value={metrics.ordersTotal}
                />
                <MetricBox
                  label={t("reports.businessSummary.orders.pending")}
                  value={metrics.pending}
                />
                <MetricBox
                  label={t("reports.businessSummary.orders.completed")}
                  value={metrics.completed}
                />
                <MetricBox
                  label={t("reports.businessSummary.orders.cancelled")}
                  value={metrics.cancelled}
                />
                <MetricBox
                  label={t("reports.businessSummary.orders.conversionRate")}
                  value={`${metrics.conversionRate}%`}
                />
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                <div>
                  <h4 className="eyebrow mb-2">{t("reports.businessSummary.orders.byStatus")}</h4>
                  <CompactList
                    rows={sortedEntries(ordersByStatus).map(([status, count]) => ({
                      key: status,
                      label: t(`orders.statuses.${status}`),
                      value: String(count),
                    }))}
                    emptyLabel={t("reports.businessSummary.orders.empty")}
                  />
                </div>
                <div>
                  <h4 className="eyebrow mb-2">{t("reports.businessSummary.orders.byType")}</h4>
                  <CompactList
                    rows={sortedEntries(ordersByType).map(([type, count]) => ({
                      key: type,
                      label: t(`orders.types.${type}`),
                      value: String(count),
                    }))}
                    emptyLabel={t("reports.businessSummary.orders.empty")}
                  />
                </div>
              </div>
              <ChartBlock
                label={t("reports.businessSummary.orders.byHour")}
                data={ordersByHour}
                xKey="hour"
                bars={[
                  {
                    dataKey: "orders",
                    name: t("reports.businessSummary.kpi.orders"),
                    fill: "var(--primary)",
                  },
                ]}
              />
            </div>
          </section>

          <section className="panel" aria-label={t("reports.businessSummary.sections.sales")}>
            <div className="panel-header">
              <h3 className="section-title">{t("reports.businessSummary.sections.sales")}</h3>
            </div>
            <div className="panel-body space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                <MetricBox
                  label={t("reports.businessSummary.sales.total")}
                  value={money(metrics.salesTotal)}
                />
                <MetricBox
                  label={t("reports.businessSummary.sales.tax")}
                  value={money(metrics.tax)}
                />
                <MetricBox
                  label={t("reports.businessSummary.sales.discount")}
                  value={money(metrics.discount)}
                />
                <MetricBox
                  label={t("reports.businessSummary.sales.serviceCharge")}
                  value={money(metrics.serviceCharge)}
                />
                <MetricBox
                  label={t("reports.businessSummary.sales.deliveryCharge")}
                  value={money(metrics.deliveryCharge)}
                />
                <MetricBox
                  label={t("reports.businessSummary.sales.refunds")}
                  value={money(metrics.refunds)}
                />
                <MetricBox
                  label={t("reports.businessSummary.sales.netSales")}
                  value={money(metrics.netSales)}
                />
              </div>
              <ChartBlock
                label={t("reports.businessSummary.sales.byDay")}
                data={salesByDay}
                xKey="date"
                bars={[
                  {
                    dataKey: "sales",
                    name: t("reports.businessSummary.kpi.sales"),
                    fill: "var(--primary)",
                  },
                ]}
              />
              <div className="grid gap-4 lg:grid-cols-2">
                <div>
                  <h4 className="eyebrow mb-2">{t("reports.businessSummary.sales.topItems")}</h4>
                  <CompactList
                    rows={namedMetricRows(
                      topItems,
                      t("reports.businessSummary.tables.qty"),
                      t("reports.businessSummary.tables.revenue"),
                      money
                    )}
                    emptyLabel={t("reports.businessSummary.sales.empty")}
                  />
                </div>
                <div>
                  <h4 className="eyebrow mb-2">
                    {t("reports.businessSummary.sales.paymentBreakdown")}
                  </h4>
                  <CompactList
                    rows={sortedEntries(paymentBreakdown).map(([method, value]) => ({
                      key: method,
                      label: t(`orders.methods.${method}`),
                      value: money(value),
                    }))}
                    emptyLabel={t("reports.businessSummary.sales.empty")}
                  />
                </div>
              </div>
            </div>
          </section>

          <section className="panel" aria-label={t("reports.businessSummary.sections.staff")}>
            <div className="panel-header">
              <h3 className="section-title">{t("reports.businessSummary.sections.staff")}</h3>
            </div>
            <div className="panel-body space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <MetricBox
                  label={t("reports.businessSummary.staff.headcount")}
                  value={metrics.headcount}
                />
                <MetricBox
                  label={t("reports.businessSummary.staff.monthlyPayroll")}
                  value={money(metrics.monthlyPayroll)}
                />
                <MetricBox
                  label={t("reports.businessSummary.staff.periodPayroll")}
                  value={money(metrics.periodPayroll)}
                />
                <MetricBox
                  label={t("reports.businessSummary.staff.attendanceHours")}
                  value={metrics.attendanceHours}
                />
              </div>
              {salesPerStaff.length === 0 ? (
                <p className="py-2 text-sm text-muted">
                  {t("reports.businessSummary.staff.empty")}
                </p>
              ) : (
                <div
                  className="overflow-x-auto"
                  role="region"
                  aria-label={t("reports.sections.records")}
                  tabIndex={0}
                >
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-line text-left text-xs text-muted">
                        <th scope="col" className="px-2 py-2 font-medium">
                          {t("reports.businessSummary.staff.member")}
                        </th>
                        <th scope="col" className="px-2 py-2 font-medium">
                          {t("reports.businessSummary.staff.role")}
                        </th>
                        <th scope="col" className="px-2 py-2 text-right font-medium">
                          {t("reports.businessSummary.staff.orders")}
                        </th>
                        <th scope="col" className="px-2 py-2 text-right font-medium">
                          {t("reports.businessSummary.staff.sales")}
                        </th>
                        <th scope="col" className="px-2 py-2 text-right font-medium">
                          {t("reports.businessSummary.staff.monthlySalary")}
                        </th>
                        <th scope="col" className="px-2 py-2 text-right font-medium">
                          {t("reports.businessSummary.staff.periodSalary")}
                        </th>
                        <th scope="col" className="px-2 py-2 text-right font-medium">
                          {t("reports.businessSummary.staff.hours")}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {salesPerStaff.map((member) => (
                        <tr key={member.userId}>
                          <td className="px-2 py-2 font-medium text-foreground">{member.name}</td>
                          <td className="px-2 py-2 text-muted">{member.role}</td>
                          <td className="px-2 py-2 text-right tabular-nums">{member.orders}</td>
                          <td className="px-2 py-2 text-right tabular-nums">
                            {money(Number(member.sales))}
                          </td>
                          <td className="px-2 py-2 text-right tabular-nums">
                            {money(Number(member.monthlySalary))}
                          </td>
                          <td className="px-2 py-2 text-right tabular-nums">
                            {money(Number(member.periodSalary))}
                          </td>
                          <td className="px-2 py-2 text-right tabular-nums">
                            {Number(member.attendanceHours)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>

          <section className="panel" aria-label={t("reports.businessSummary.sections.procurement")}>
            <div className="panel-header">
              <h3 className="section-title">
                {t("reports.businessSummary.sections.procurement")}
              </h3>
            </div>
            <div className="panel-body space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <MetricBox
                  label={t("reports.businessSummary.procurement.buyTotal")}
                  value={money(metrics.buyTotal)}
                />
                <MetricBox
                  label={t("reports.businessSummary.procurement.sellTotal")}
                  value={money(metrics.sellTotal)}
                />
                <MetricBox
                  label={t("reports.businessSummary.procurement.grossMargin")}
                  value={money(metrics.grossMargin)}
                />
                <MetricBox
                  label={t("reports.businessSummary.procurement.purchaseOrders")}
                  value={metrics.purchaseOrders}
                />
                <MetricBox
                  label={t("reports.businessSummary.procurement.receivedOrders")}
                  value={metrics.receivedOrders}
                />
                <MetricBox
                  label={t("reports.businessSummary.procurement.pendingOrders")}
                  value={metrics.pendingOrders}
                />
              </div>
              <ChartBlock
                label={t("reports.businessSummary.procurement.byDay")}
                data={procurementByDay}
                xKey="date"
                bars={[
                  {
                    dataKey: "buy",
                    name: t("reports.businessSummary.procurement.buy"),
                    fill: "var(--info)",
                  },
                  {
                    dataKey: "sell",
                    name: t("reports.businessSummary.procurement.sell"),
                    fill: "var(--primary)",
                  },
                ]}
              />
              <div className="grid gap-4 lg:grid-cols-2">
                <div>
                  <h4 className="eyebrow mb-2">
                    {t("reports.businessSummary.procurement.topSuppliers")}
                  </h4>
                  <CompactList
                    rows={topSuppliers.map((supplier, index) => ({
                      key: `${supplier.name}-${index}`,
                      label: supplier.name,
                      value: `${supplier.orders} ${t(
                        "reports.businessSummary.procurement.orders"
                      )} · ${money(Number(supplier.amount))}`,
                    }))}
                    emptyLabel={t("reports.businessSummary.procurement.empty")}
                  />
                </div>
                <div>
                  <h4 className="eyebrow mb-2">
                    {t("reports.businessSummary.procurement.topIngredients")}
                  </h4>
                  <CompactList
                    rows={topIngredients.map((ingredient, index) => ({
                      key: `${ingredient.name}-${index}`,
                      label: ingredient.name,
                      value: `${ingredient.qty} ${t(
                        "reports.businessSummary.tables.qty"
                      )} · ${t("reports.businessSummary.procurement.cost")} ${money(
                        Number(ingredient.cost)
                      )}`,
                    }))}
                    emptyLabel={t("reports.businessSummary.procurement.empty")}
                  />
                </div>
              </div>
            </div>
          </section>
        </>
      ) : null}
    </section>
  );
}
