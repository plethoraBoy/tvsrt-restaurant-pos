"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { normalizeRoleName } from "@restaurant-pos/shared";
import { ChevronDown, Download } from "lucide-react";
import {
  Badge,
  Button,
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownTrigger,
  Field,
  Input,
  type DataTableColumn,
  type DataTableSortState,
} from "@restaurant-pos/ui";
import { LocalizedDataTable as DataTable } from "@/components/common/LocalizedDataTable";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import api from "@/lib/api";
import { queryKeys, queryOptionsFor } from "@/lib/query/keys";
import { useMoney } from "@/lib/format";
import { localizedBusinessName } from "@/lib/localizedBusinessName";
import { buildReportQuery, defaultReportRange, previousReportRange } from "@/lib/reports/filters";
import {
  buildReportExportRequest,
  REPORT_EXPORT_FORMAT_LABEL_KEYS,
  REPORT_EXPORT_FORMATS,
  REPORT_EXPORT_TYPE_LABEL_KEYS,
  REPORT_EXPORT_TYPES,
  isReportExportType,
  type ReportExportFormat,
  type ReportExportType,
} from "@/lib/reports/exports";
import { compareSalesReports, formatComparisonDelta } from "@/lib/reports/summary";
import type { BusinessSummaryReport } from "@/lib/reports/business-summary";
import BusinessSummaryPanel from "@/components/reports/BusinessSummaryPanel";
import { ErrorState, LoadingState } from "@/components/common/PageStates";
import type {
  BranchOption,
  CategoryOption,
  InventoryReportRow,
  PagedEnvelope,
  ReportFilterState,
  SalesOrderRecord,
  SalesReport,
  StaffReportRow,
} from "@/lib/reports/types";
import { useAuthStore } from "@/store/authStore";
import { usePermissions } from "@/hooks/usePermissions";

export default function ReportsPage() {
  const t = useTranslations();
  const locale = useLocale();
  const money = useMoney();
  const user = useAuthStore((state) => state.user);
  const { isSuperAdmin } = usePermissions();
  const userBranchId = user?.branchId;
  const normalizedRole = normalizeRoleName(user?.role ?? "");
  const canOverrideBranch = isSuperAdmin || normalizedRole === "RESTAURANT_OWNER";
  const branchLocked = Boolean(userBranchId) && !canOverrideBranch;
  const [filters, setFilters] = useState<ReportFilterState>(() => ({
    ...defaultReportRange(7),
    branchId: userBranchId ?? "",
    categoryId: "",
  }));
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<DataTableSortState>({
    columnId: "createdAt",
    direction: "desc",
  });
  const [exportType, setExportType] = useState<ReportExportType>("sales");

  // Backend report/export routes ignore a client branch override for
  // branch-bound accounts. Derive the server-equivalent filter in render so
  // the displayed scope always matches what the backend actually returns.
  const effectiveBranchId = branchLocked ? userBranchId ?? "" : filters.branchId;
  const effectiveFilters = useMemo<ReportFilterState>(
    () => ({ ...filters, branchId: effectiveBranchId }),
    [filters, effectiveBranchId],
  );

  const filterParams = useMemo(() => buildReportQuery(effectiveFilters), [effectiveFilters]);
  const previousFilters = useMemo<ReportFilterState>(
    () => ({ ...effectiveFilters, ...previousReportRange(effectiveFilters.from, effectiveFilters.to) }),
    [effectiveFilters]
  );
  const previousParams = useMemo(() => buildReportQuery(previousFilters), [previousFilters]);

  const branches = useQuery({
    queryKey: ["branches"],
    queryFn: async () => (await api.get<BranchOption[]>("/branches")).data,
  });
  const categories = useQuery({
    queryKey: queryKeys.menu.categories(),
    queryFn: async () => (await api.get<CategoryOption[]>("/categories")).data,
    ...queryOptionsFor("menu"),
  });

  const branchOptions = useMemo<BranchOption[]>(() => {
    const list = branches.data ?? [];
    if (!userBranchId || list.some((branch) => branch.id === userBranchId)) return list;
    return [{ id: userBranchId, name: user?.branchName ?? userBranchId }, ...list];
  }, [branches.data, user?.branchName, userBranchId]);

  const summary = useQuery({
    queryKey: queryKeys.reports.summary(filterParams),
    queryFn: async () =>
      (await api.get<BusinessSummaryReport>("/reports/summary", { params: filterParams })).data,
    ...queryOptionsFor("reports"),
  });
  const sales = useQuery({
    queryKey: queryKeys.reports.sales(filterParams),
    queryFn: async () => (await api.get<SalesReport>("/reports/sales", { params: filterParams })).data,
    ...queryOptionsFor("reports"),
  });
  const previousSales = useQuery({
    queryKey: queryKeys.reports.sales(previousParams),
    queryFn: async () => (await api.get<SalesReport>("/reports/sales", { params: previousParams })).data,
    ...queryOptionsFor("reports"),
  });
  const pagedSales = useQuery({
    queryKey: queryKeys.reports.pagedSales(
      filterParams,
      page,
      pageSize,
      search,
      `${sort.columnId}:${sort.direction}`,
    ),
    queryFn: async () =>
      (await api.get<PagedEnvelope<SalesOrderRecord>>("/reports/sales/paged", {
        params: {
          ...filterParams,
          page,
          pageSize,
          search,
          sortBy: sort.columnId,
          sortDir: sort.direction,
        },
      })).data,
    ...queryOptionsFor("reports"),
    placeholderData: keepPreviousData,
  });
  const inventory = useQuery({
    queryKey: queryKeys.reports.inventory(filterParams),
    queryFn: async () => (await api.get<InventoryReportRow[]>("/reports/inventory", { params: filterParams })).data,
    ...queryOptionsFor("reports"),
  });
  const staff = useQuery({
    queryKey: queryKeys.reports.staff(filterParams),
    queryFn: async () => (await api.get<StaffReportRow[]>("/reports/staff", { params: filterParams })).data,
    ...queryOptionsFor("reports"),
  });

  const byDayData = Object.entries(sales.data?.byDay ?? {}).map(([date, value]) => ({
    date,
    sales: Number(value),
  }));
  const comparison = compareSalesReports(sales.data, previousSales.data);
  const lowStockCount = (inventory.data ?? []).filter(
    (row) => Number(row.quantity) <= Number(row.ingredient.minStock)
  ).length;

  const comparisonItems = [
    { label: t("reports.comparison.sales"), metric: comparison.sales, asMoney: true },
    { label: t("reports.comparison.orders"), metric: comparison.orders, asMoney: false },
    { label: t("reports.comparison.averageOrder"), metric: comparison.averageOrder, asMoney: true },
  ];

  const downloadReport = async (type: ReportExportType, format: ReportExportFormat) => {
    const request = buildReportExportRequest(type, format, effectiveFilters);
    const response = await api.get<Blob>(request.path, {
      params: request.params,
      responseType: "blob",
    });
    const url = URL.createObjectURL(response.data);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = request.filename;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-5">
      <div className="page-header">
        <h1 className="page-title">{t("reports.title")}</h1>
        <div className="toolbar flex-nowrap overflow-x-auto">
          <Button type="button" className="text-xs sm:text-sm" onClick={() => void downloadReport("sales", "csv")}>
            <Download size={14} aria-hidden="true" /> {t("reports.actions.exportCsv")}
          </Button>
          <Button type="button" variant="outline" className="text-xs sm:text-sm" onClick={() => void downloadReport("inventory", "csv")}>
            <Download size={14} aria-hidden="true" /> {t("reports.actions.exportInventoryCsv")}
          </Button>
          <Button type="button" variant="outline" className="text-xs sm:text-sm" onClick={() => void downloadReport("staff", "csv")}>
            <Download size={14} aria-hidden="true" /> {t("reports.actions.exportStaffCsv")}
          </Button>
        </div>
      </div>

      <section className="card p-4">
        {/* Bottom-align the labelled field with the bare buttons: otherwise
            items-center centres the whole label+control stack, dropping the
            trigger ~11px below its neighbours. Never wrap the action row. */}
        <div className="toolbar flex-nowrap items-end overflow-x-auto">
          <div className="flex min-w-48 flex-1 flex-col justify-end sm:max-w-64">
            <span className="field-label">{t("reports.fields.reportType")}</span>
            <Dropdown
              selectionMode="single"
              selectedKeys={new Set([exportType])}
              onSelectionChange={(keys) => {
                const value = [...keys][0];
                if (value && isReportExportType(value)) setExportType(value);
              }}
            >
              <DropdownTrigger className="control-input w-full min-w-0 flex w-full items-center justify-between gap-2 text-left">
                <span className="min-w-0 truncate">{t(REPORT_EXPORT_TYPE_LABEL_KEYS[exportType])}</span>
                <ChevronDown size={14} aria-hidden className="shrink-0 text-muted" />
              </DropdownTrigger>
              <DropdownContent label={t("reports.fields.reportType")}>
                {REPORT_EXPORT_TYPES.map((type) => (
                  <DropdownItem key={type} id={type}>
                    {t(REPORT_EXPORT_TYPE_LABEL_KEYS[type])}
                  </DropdownItem>
                ))}
              </DropdownContent>
            </Dropdown>
          </div>
          {REPORT_EXPORT_FORMATS.filter((format) => format !== "csv").map((format) => (
            <Button
              key={format}
              type="button"
              variant="outline"
              className="text-xs sm:text-sm"
              onClick={() => void downloadReport(exportType, format)}
            >
              <Download size={14} aria-hidden="true" /> {t(REPORT_EXPORT_FORMAT_LABEL_KEYS[format])}
            </Button>
          ))}
        </div>
      </section>

      <section className="card grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
        <Field label={t("reports.fields.from")} htmlFor="reports-from">
          <Input
            id="reports-from"
            type="date"
            className="tabular-nums"
            value={filters.from}
            onChange={(event) => {
              setFilters({ ...filters, from: event.target.value });
              setPage(1);
            }}
          />
        </Field>
        <Field label={t("reports.fields.to")} htmlFor="reports-to">
          <Input
            id="reports-to"
            type="date"
            className="tabular-nums"
            value={filters.to}
            onChange={(event) => {
              setFilters({ ...filters, to: event.target.value });
              setPage(1);
            }}
          />
        </Field>
        <Field label={t("reports.fields.branch")} htmlFor="reports-branch">
          <select
            id="reports-branch"
            className="control-input w-full min-w-0 w-full min-w-0"
            value={effectiveBranchId}
            disabled={branchLocked}
            onChange={(event) => {
              if (branchLocked) return;
              setFilters({ ...filters, branchId: event.target.value });
              setPage(1);
            }}
          >
            <option value="">{t("common.labels.allBranches")}</option>
            {branchOptions.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("reports.fields.category")} htmlFor="reports-category">
          <select
            id="reports-category"
            className="control-input w-full min-w-0 w-full min-w-0"
            value={filters.categoryId}
            onChange={(event) => {
              setFilters({ ...filters, categoryId: event.target.value });
              setPage(1);
            }}
          >
            <option value="">{t("reports.fields.allCategories")}</option>
            {(categories.data ?? []).map((category) => (
              <option key={category.id} value={category.id}>
                {localizedBusinessName(category.nameTa, category.name, locale)}
              </option>
            ))}
          </select>
        </Field>
      </section>

      <div id="summary" className="scroll-mt-4">
        <BusinessSummaryPanel
          data={summary.data}
          loading={summary.isLoading}
          error={summary.isError}
          onViewRecords={() =>
            document.getElementById("sales-records")?.scrollIntoView({ behavior: "smooth", block: "start" })
          }
        />
      </div>

      {sales.isLoading || pagedSales.isLoading ? (
        <LoadingState label={t("common.states.loading")} />
      ) : null}
      {sales.isError || pagedSales.isError ? (
        <ErrorState label={t("common.states.error")} />
      ) : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {[
          { label: t("reports.cards.grossSales"), value: money(Number(sales.data?.totalSales ?? 0)) },
          { label: t("reports.cards.orders"), value: String(sales.data?.totalOrders ?? 0) },
          { label: t("reports.cards.averageOrder"), value: money(Number(sales.data?.avgOrderValue ?? 0)) },
          { label: t("reports.cards.lowStock"), value: String(lowStockCount) },
          { label: t("reports.cards.staffMembers"), value: String(staff.data?.length ?? 0) },
          { label: t("reports.cards.inventoryItems"), value: String(inventory.data?.length ?? 0) },
        ].map((card) => (
          <div key={card.label} className="stat-card">
            <div className="eyebrow">{card.label}</div>
            <div className="metric-value">{card.value}</div>
          </div>
        ))}
      </div>

      <section className="panel">
        <div className="panel-header">
          <h2 className="section-title">{t("reports.comparison.title")}</h2>
        </div>
        <div className="panel-body grid gap-3 md:grid-cols-3">
          {comparisonItems.map((item) => (
            <div key={item.label} className="rounded-[var(--radius-md)] border border-line bg-surface p-3">
              <div className="eyebrow">{item.label}</div>
              <div className="mt-1 text-lg font-semibold tabular-nums text-foreground">
                {item.asMoney ? money(item.metric.current) : item.metric.current}
              </div>
              <div className="field-help mt-1 tabular-nums">
                {t("reports.comparison.previous")}:{" "}
                {item.asMoney ? money(item.metric.previous) : item.metric.previous}
              </div>
              <div className={`mt-1 text-sm font-semibold tabular-nums ${
                item.metric.delta === null
                  ? "text-muted"
                  : item.metric.delta < 0
                    ? "text-danger"
                    : "text-success"
              }`}>
                {item.metric.delta === null
                  ? t("reports.labels.noComparison")
                  : formatComparisonDelta(item.metric.delta)}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <h2 className="section-title">{t("reports.sections.salesByDay")}</h2>
        </div>
        <div className="panel-body">
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={byDayData}>
              <XAxis dataKey="date" tick={{ fontSize: 10 }} />
              <YAxis />
              <Tooltip />
              <Bar dataKey="sales" fill="var(--primary)" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="panel">
          <div className="panel-header">
            <h2 className="section-title">{t("reports.sections.topItems")}</h2>
          </div>
          <div className="panel-body">
            <ul className="divide-y divide-line text-sm">
              {(sales.data?.topItems ?? []).map((item) => (
                <li key={`${item.name}-${item.revenue}`} className="flex items-center justify-between gap-2 py-2">
                  <span className="truncate text-foreground">{item.name}</span>
                  <span className="shrink-0 text-xs font-semibold tabular-nums text-primary">
                    {item.qty} {t("reports.labels.sold")} | {money(item.revenue)}
                  </span>
                </li>
              ))}
              {!sales.data?.topItems?.length && <li className="py-2 text-sm text-muted">{t("common.states.empty")}</li>}
            </ul>
          </div>
        </section>
        <section className="panel">
          <div className="panel-header">
            <h2 className="section-title">{t("reports.sections.paymentBreakdown")}</h2>
          </div>
          <div className="panel-body">
            <ul className="divide-y divide-line text-sm">
              {Object.entries(sales.data?.paymentBreakdown ?? {}).map(([method, value]) => (
                <li key={method} className="flex items-center justify-between gap-2 py-2">
                  <span className="text-foreground">{t(`orders.methods.${method}`)}</span>
                  <Badge tone="info" className="tabular-nums">{money(Number(value))}</Badge>
                </li>
              ))}
              {!Object.keys(sales.data?.paymentBreakdown ?? {}).length && (
                <li className="py-2 text-sm text-muted">{t("common.states.empty")}</li>
              )}
            </ul>
          </div>
        </section>
      </div>

      <section id="sales-records" className="panel">
        <div className="panel-header">
          <h2 className="section-title">{t("reports.sections.records")}</h2>
        </div>
        <div className="panel-body">
          <DataTable<SalesOrderRecord>
            data={pagedSales.data?.data ?? []}
            columns={
              [
                {
                  id: "createdAt",
                  header: t("common.labels.date"),
                  cell: (order) => (
                    <span className="tabular-nums">
                      {new Date(order.createdAt).toLocaleString()}
                    </span>
                  ),
                  value: (order) => order.createdAt,
                  sortable: true,
                  nowrap: true,
                },
                {
                  id: "orderNumber",
                  header: t("common.labels.orderNumber"),
                  cell: (order) => <span className="tabular-nums">{order.orderNumber}</span>,
                  value: (order) => order.orderNumber,
                  sortable: true,
                },
                {
                  id: "branch",
                  header: t("common.labels.branch"),
                  cell: (order) => order.branch?.name ?? t("dashboard.none"),
                  value: (order) => order.branch?.name ?? "",
                },
                {
                  id: "items",
                  header: t("reports.labels.items"),
                  cell: (order) => (
                    <span className="block max-w-xs truncate">
                      {order.items.length === 0
                        ? t("dashboard.none")
                        : order.items
                            .map(
                              (item) =>
                                `${localizedBusinessName(item.menuItem?.nameTa, item.menuItem?.name, locale)} × ${item.quantity}`
                            )
                            .join(", ")}
                    </span>
                  ),
                  value: (order) =>
                    order.items
                      .map((item) => localizedBusinessName(item.menuItem?.nameTa, item.menuItem?.name, locale))
                      .join(" "),
                },
                {
                  id: "total",
                  header: t("common.labels.total"),
                  cell: (order) => (
                    <span className="font-medium tabular-nums">{money(Number(order.total))}</span>
                  ),
                  value: (order) => Number(order.total),
                  sortable: true,
                  align: "right",
                  nowrap: true,
                },
              ] satisfies DataTableColumn<SalesOrderRecord>[]
            }
            getRowId={(order) => order.id}
            ariaLabel={t("reports.sections.records")}
            emptyLabel={t("common.states.empty")}
            search={{
              value: search,
              onChange: setSearch,
              placeholder: t("pos.searchPlaceholder"),
            }}
            sort={{
              value: sort,
              onChange: (next) =>
                setSort(next ?? { columnId: "createdAt", direction: "desc" }),
            }}
            pagination={{
              page: pagedSales.data?.page ?? page,
              pageSize,
              total: pagedSales.data?.total ?? 0,
              onPageChange: setPage,
              onPageSizeChange: (size) => {
                setPageSize(size);
                setPage(1);
              },
              disabled: pagedSales.isFetching,
              hideWhenSinglePage: false,
            }}
            labels={{
              search: t("common.actions.search"),
              clearSearch: t("common.actions.cancel"),
              searchPlaceholder: t("pos.searchPlaceholder"),
              all: t("pos.all"),
              rowsPerPage: t("reports.fields.pageSize"),
              showing: (from, to, total) =>
                `${from}–${to} ${t("reports.labels.of")} ${total} ${t("reports.labels.records")}`,
              previousPage: t("common.actions.back"),
              nextPage: t("common.actions.next"),
            }}
          />
        </div>
      </section>
    </div>
  );
}
