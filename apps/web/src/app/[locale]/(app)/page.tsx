"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { normalizeRoleName } from "@restaurant-pos/shared";
import {
  ArrowUpRight,
  BadgeIndianRupee,
  ChefHat,
  CircleCheck,
  CircleX,
  ClipboardList,
  Package,
  ReceiptText,
  TrendingDown,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import { Alert, Badge, Button, Spinner, type DataTableColumn } from "@restaurant-pos/ui";
import { LocalizedDataTable as DataTable } from "@/components/common/LocalizedDataTable";
import BrandMark from "@/components/shared/BrandMark";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import CustomSections from "@/components/dashboard/CustomSections";
import api from "@/lib/api";
import { queryKeys, queryOptionsFor } from "@/lib/query/keys";
import { cn } from "@/lib/cn";
import {
  getStationKey,
  getStatusKey,
  isActiveTicket,
  parseKitchenTickets,
  sortTicketsForKitchen,
} from "@/lib/kitchen/tickets";
import { Link } from "@/i18n/navigation";
import { navigationSections, type NavKey } from "@/config/navigation";
import { usePermissions } from "@/hooks/usePermissions";
import { useMoney, useTime } from "@/lib/format";
import { buildReportQuery, defaultReportRange, previousReportRange } from "@/lib/reports/filters";
import { compareSalesReports, formatComparisonDelta } from "@/lib/reports/summary";
import type {
  BranchOption,
  CategoryOption,
  DashboardReport,
  ReportFilterState,
  SalesReport,
} from "@/lib/reports/types";
import { useAuthStore } from "@/store/authStore";

export default function DashboardPage() {
  const t = useTranslations();
  const locale = useLocale();
  const money = useMoney();
  const formatTime = useTime();
  const user = useAuthStore((state) => state.user);
  const { can, isSuperAdmin } = usePermissions();
  const userBranchId = user?.branchId;
  const normalizedRole = normalizeRoleName(user?.role ?? "");
  const branchLocked =
    Boolean(userBranchId) && !isSuperAdmin && normalizedRole !== "RESTAURANT_OWNER";
  const localizedName = (value: { name?: string | null; nameTa?: string | null } | null | undefined) =>
    locale.startsWith("ta") && value?.nameTa ? value.nameTa : (value?.name ?? "");
  const [filters, setFilters] = useState<ReportFilterState>(() => ({
    ...defaultReportRange(1),
    branchId: userBranchId ?? "",
    categoryId: "",
  }));

  // Branch-bound accounts cannot override their server-enforced scope. Derive
  // the effective filter in render rather than mirroring it into state in an
  // effect, so late auth hydration and role changes stay consistent.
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

  const dashboard = useQuery({
    queryKey: queryKeys.reports.dashboard(filterParams),
    queryFn: async () => (await api.get<DashboardReport>("/reports/dashboard", { params: filterParams })).data,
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

  // Kitchen Order Tickets (KOT) are created per station when an order is placed.
  const kitchenTickets = useQuery({
    queryKey: queryKeys.kitchen.dashboard(effectiveBranchId),
    queryFn: async () =>
      parseKitchenTickets(
        (
          await api.get("/kitchen/tickets", {
            params: { branchId: effectiveBranchId || undefined },
          })
        ).data,
      ),
    refetchInterval: 15_000,
  });
  const activeTickets = useMemo(
    () => sortTicketsForKitchen((kitchenTickets.data ?? []).filter(isActiveTicket)),
    [kitchenTickets.data],
  );

  const cards: Array<{
    label: string;
    value: string | number;
    icon: LucideIcon;
    featured?: boolean;
  }> = [
    {
      label: t("dashboard.cards.grossSales"),
      value: money(dashboard.data?.totalSales ?? 0),
      icon: BadgeIndianRupee,
      featured: true,
    },
    { label: t("dashboard.cards.orders"), value: dashboard.data?.totalOrders ?? 0, icon: ClipboardList },
    { label: t("dashboard.cards.averageOrder"), value: money(dashboard.data?.avgOrderValue ?? 0), icon: ReceiptText },
    { label: t("dashboard.cards.pending"), value: dashboard.data?.pending ?? 0, icon: ClipboardList },
    { label: t("dashboard.cards.completed"), value: dashboard.data?.completed ?? 0, icon: CircleCheck },
    { label: t("dashboard.cards.cancelled"), value: dashboard.data?.cancelled ?? 0, icon: CircleX },
  ];

  const comparison = compareSalesReports(sales.data, previousSales.data);
  const comparisonItems = [
    { label: t("reports.comparison.sales"), metric: comparison.sales, asMoney: true },
    { label: t("reports.comparison.orders"), metric: comparison.orders, asMoney: false },
    { label: t("reports.comparison.averageOrder"), metric: comparison.averageOrder, asMoney: true },
  ];

  const moduleCards = useMemo(() => {
    const byId = new Map(
      navigationSections.flatMap((section) => section.items).map((entry) => [entry.id, entry]),
    );
    // The stable dashboard card ids map to canonical catalog nav keys; looking
    // them up by the legacy card id filtered every card out.
    const definitions: Array<{
      id: string;
      navId: NavKey;
      count?: string | number;
      note?: string;
    }> = [
      { id: "pos", navId: "posTerminal", count: dashboard.data?.totalOrders ?? "—" },
      { id: "orders", navId: "orderManagement", count: dashboard.data?.totalOrders ?? "—", note: t("dashboard.cards.orders") },
      { id: "kitchen", navId: "kitchenDisplaySystem", count: activeTickets.length, note: t("dashboard.cards.pending") },
      { id: "tables", navId: "tableManagement" },
      { id: "menu", navId: "menuEngineering" },
      { id: "inventory", navId: "inventoryDashboard" },
      { id: "customers", navId: "customerCrm" },
      { id: "reports", navId: "salesReports", count: money(dashboard.data?.totalSales ?? 0), note: t("dashboard.cards.grossSales") },
      { id: "branches", navId: "branchOverview", count: branches.data?.length ?? "—" },
      { id: "settings", navId: "applicationSettings" },
    ];

    return definitions
      .map((definition) => {
        const entry = byId.get(definition.navId);
        if (!entry?.to || !can(entry.permission)) return null;
        return {
          id: definition.id,
          href: entry.to,
          label: t(entry.labelKey),
          icon: entry.icon,
          count: definition.count,
          note: definition.note,
        };
      })
      .filter((card): card is NonNullable<typeof card> => card !== null);
  }, [activeTickets.length, branches.data?.length, can, dashboard.data, money, t]);

  return (
    <div className="space-y-5">
      <div className="page-header">
        <div className="flex min-w-0 items-center gap-3">
          <BrandMark
            width={44}
            surface="auto"
            alt=""
            loading="eager"
            className="hidden shrink-0 sm:block"
          />
          <div className="min-w-0">
            <Badge tone="success" variant="dot">
              {t("dashboard.liveStatus")}
            </Badge>
            <h1 className="page-title mt-3">{t("dashboard.title")}</h1>
            <p className="page-subtitle">{t("dashboard.subtitle")}</p>
          </div>
        </div>
        <Badge className="tabular-nums">{filters.from} → {filters.to}</Badge>
      </div>

      <div className="card flex flex-wrap items-end gap-2 p-4 sm:gap-3">
        <label className="flex w-full min-w-0 flex-1 flex-col sm:w-auto sm:min-w-40 sm:max-w-56">
          <span className="field-label">{t("reports.fields.from")}</span>
          <input
            type="date"
            className="control-input w-full min-w-0"
            value={filters.from}
            onChange={(event) => setFilters({ ...filters, from: event.target.value })}
          />
        </label>
        <label className="flex w-full min-w-0 flex-1 flex-col sm:w-auto sm:min-w-40 sm:max-w-56">
          <span className="field-label">{t("reports.fields.to")}</span>
          <input
            type="date"
            className="control-input w-full min-w-0"
            value={filters.to}
            onChange={(event) => setFilters({ ...filters, to: event.target.value })}
          />
        </label>
        <label className="flex w-full min-w-0 flex-1 flex-col sm:w-auto sm:min-w-48 sm:max-w-64">
          <span className="field-label">{t("reports.fields.branch")}</span>
          <select
            className="control-input w-full min-w-0"
            value={effectiveBranchId}
            disabled={branchLocked}
            onChange={(event) => {
              if (branchLocked) return;
              setFilters({ ...filters, branchId: event.target.value });
            }}
          >
            <option value="">{t("common.labels.allBranches")}</option>
            {branchOptions.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex w-full min-w-0 flex-1 flex-col sm:w-auto sm:min-w-48 sm:max-w-64">
          <span className="field-label">{t("reports.fields.category")}</span>
          <select
            className="control-input w-full min-w-0"
            value={filters.categoryId}
            onChange={(event) => setFilters({ ...filters, categoryId: event.target.value })}
          >
            <option value="">{t("reports.fields.allCategories")}</option>
            {(categories.data ?? []).map((category) => (
              <option key={category.id} value={category.id}>
                {localizedName(category)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <section aria-label={t("app.shell.quickActions")} className="space-y-2">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {moduleCards.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.id}
                href={card.href}
                data-testid={`module-card-${card.id}`}
                className="card group flex min-w-0 items-center gap-3 p-3 transition hover:border-primary/40 hover:shadow-md"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-[var(--radius-md)] bg-primary/10 text-primary">
                  <Icon size={17} aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{card.label}</span>
                  {card.count !== undefined ? (
                    <span className="block truncate text-xs text-muted tabular-nums">
                      {card.note ? `${card.note}: ` : ""}{card.count}
                    </span>
                  ) : null}
                </span>
                <ArrowUpRight
                  size={14}
                  className="shrink-0 text-subtle transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                  aria-hidden
                />
              </Link>
            );
          })}
        </div>
      </section>

      <CustomSections />

      {dashboard.isLoading ? (
        <div role="status" className="card flex items-center gap-2.5 p-4 text-sm text-muted">
          <Spinner size={16} />
          {t("common.states.loading")}
        </div>
      ) : null}
      {dashboard.isError ? (
        <Alert
          role="alert"
          tone="danger"
          title={t("common.states.error")}
          className="items-center border-danger p-4"
        />
      ) : null}

      <div data-dashboard-grid className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className={cn("stat-card p-4", card.featured && "border-primary")}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="eyebrow truncate">{card.label}</p>
                  <p className="metric-value text-2xl">{card.value}</p>
                </div>
                <span
                  className={cn(
                    "grid size-9 shrink-0 place-items-center rounded-[var(--radius-md)]",
                    card.featured ? "bg-primary text-primary-contrast" : "bg-accent text-primary",
                  )}
                >
                  <Icon size={18} aria-hidden />
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="panel">
          <div className="panel-header">
            <h2 className="section-title">{t("reports.comparison.title")}</h2>
            <Badge>{t("dashboard.comparison")}</Badge>
          </div>
          <div className="panel-body">
            <div className="grid gap-3 md:grid-cols-3">
              {comparisonItems.map((item) => {
                const down = item.metric.delta !== null && item.metric.delta < 0;
                return (
                  <div key={item.label} className="rounded-[var(--radius-md)] border border-line bg-surface p-4">
                    <p className="eyebrow">{item.label}</p>
                    <p className="mt-2 text-2xl font-semibold leading-none tabular-nums text-foreground">
                      {item.asMoney ? money(item.metric.current) : item.metric.current}
                    </p>
                    <p className="mt-2 text-xs text-muted">
                      {t("reports.comparison.previous")}: {item.asMoney ? money(item.metric.previous) : item.metric.previous}
                    </p>
                    <Badge
                      tone={
                        item.metric.delta === null
                          ? "neutral"
                          : down
                            ? "danger"
                            : "success"
                      }
                      className="mt-3"
                    >
                      {item.metric.delta === null ? null : down ? (
                        <TrendingDown size={13} aria-hidden />
                      ) : (
                        <TrendingUp size={13} aria-hidden />
                      )}
                      {item.metric.delta === null
                        ? t("reports.labels.noComparison")
                        : formatComparisonDelta(item.metric.delta)}
                    </Badge>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h2 className="section-title">{t("dashboard.sections.lowStock")}</h2>
            <span className="grid size-8 shrink-0 place-items-center rounded-[var(--radius-md)] bg-warning-bg text-warning">
              <Package size={16} aria-hidden />
            </span>
          </div>
          <div className="panel-body">
            <ul className="space-y-2 text-sm">
              {(dashboard.data?.lowStock ?? []).map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] bg-surface px-3 py-2">
                  <span className="truncate font-medium">
                    {localizedName(item.ingredient)}
                  </span>
                  <Badge tone="danger" className="shrink-0 tabular-nums">
                    {String(item.quantity)} {item.ingredient?.unit ?? ""}
                  </Badge>
                </li>
              ))}
              {!dashboard.data?.lowStock?.length ? (
                <li className="muted flex items-center justify-center gap-2 rounded-[var(--radius-md)] bg-surface px-3 py-5 text-center">
                  <BrandMark width={24} alt="" className="opacity-70" />
                  {t("dashboard.none")}
                </li>
              ) : null}
            </ul>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header flex-wrap gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-[var(--radius-md)] bg-accent text-primary">
              <ChefHat size={18} aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="eyebrow">
                {t("dashboard.kot")} · {t("kitchen.filters.summary", { count: activeTickets.length })}
              </p>
              <h2 className="section-title">{t("kitchen.title")}</h2>
            </div>
          </div>
          <Button asChild variant="outline" size="sm" className="h-9 shrink-0 text-xs">
            <Link href="/kitchen">
              {t("kitchen.title")}
              <ArrowUpRight size={14} aria-hidden />
            </Link>
          </Button>
        </div>
        <div className="panel-body">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {activeTickets.slice(0, 4).map((ticket) => {
              const status = getStatusKey(ticket);
              const station = getStationKey(ticket.station);
              return (
                <Link
                  key={ticket.id}
                  href="/kitchen"
                  className="flex min-w-0 flex-col rounded-[var(--radius-md)] border border-line bg-surface p-4 transition-colors hover:border-primary"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold tabular-nums">
                        {t("kitchen.labels.order", {
                          number: ticket.order?.orderNumber ?? ticket.orderId,
                        })}
                      </p>
                      <p className="eyebrow mt-1">{t(`kitchen.stations.${station}`)}</p>
                    </div>
                    <Badge
                      tone={status === "ready" ? "success" : "info"}
                      className="max-w-[45%] shrink-0 truncate"
                    >
                      {t(`kitchen.status.${status}`)}
                    </Badge>
                  </div>
                  <div className="mt-3 space-y-1 border-t border-line pt-3 text-xs text-muted">
                    {(ticket.order?.items ?? []).slice(0, 3).map((item) => (
                      <p key={item.id} className="truncate">
                        <span className="font-semibold tabular-nums text-foreground">{item.quantity}×</span>{" "}
                        {item.menuItem ? localizedName(item.menuItem) : t("common.labels.items")}
                      </p>
                    ))}
                    {(ticket.order?.items?.length ?? 0) > 3 ? (
                      <p>+{(ticket.order?.items?.length ?? 0) - 3}</p>
                    ) : null}
                  </div>
                </Link>
              );
            })}
            {activeTickets.length === 0 ? (
              <p className="muted col-span-full flex items-center justify-center gap-2 rounded-[var(--radius-md)] border border-dashed border-line bg-surface px-4 py-6 text-center text-sm">
                <BrandMark width={28} alt="" className="opacity-70" />
                {t("kitchen.empty")}
              </p>
            ) : null}
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <h2 className="section-title">{t("dashboard.sections.topProducts")}</h2>
        </div>
        <div className="panel-body">
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dashboard.data?.bestSellers ?? []}>
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis />
                <Tooltip />
                <Bar dataKey="qty" fill="var(--color-primary)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="panel overflow-hidden">
        <div className="panel-header">
          <h2 className="section-title">{t("dashboard.sections.transactions")}</h2>
        </div>
        <div className="panel-body">
          <DataTable<DashboardReport["recent"][number]>
          data={dashboard.data?.recent ?? []}
          columns={
            [
              {
                id: "orderNumber",
                header: t("dashboard.table.orderNumber"),
                cell: (order) => <span className="font-semibold">{order.orderNumber}</span>,
                value: (order) => order.orderNumber,
                sortable: true,
              },
              {
                id: "table",
                header: t("dashboard.table.table"),
                cell: (order) => order.table?.number ?? t("dashboard.none"),
                value: (order) => order.table?.number ?? "",
                sortable: true,
              },
              {
                id: "total",
                header: t("dashboard.table.total"),
                cell: (order) => (
                  <span className="font-semibold tabular-nums">{money(Number(order.total))}</span>
                ),
                value: (order) => Number(order.total),
                sortable: true,
                align: "right",
              },
              {
                id: "status",
                header: t("dashboard.table.status"),
                cell: (order) => <Badge>{t(`orders.statuses.${order.status}`)}</Badge>,
                value: (order) => order.status,
              },
              {
                id: "time",
                header: t("dashboard.table.time"),
                cell: (order) => (
                  <span className="text-muted tabular-nums">{formatTime(order.createdAt)}</span>
                ),
                value: (order) => order.createdAt,
                sortable: true,
              },
            ] satisfies DataTableColumn<DashboardReport["recent"][number]>[]
          }
          getRowId={(order) => order.id}
          ariaLabel={t("dashboard.sections.transactions")}
          emptyLabel={t("dashboard.empty")}
          labels={{
            search: t("common.actions.search"),
            searchPlaceholder: t("pos.searchPlaceholder"),
            all: t("pos.all"),
            rowsPerPage: t("reports.fields.pageSize"),
            showing: (from, to, total) => t("dashboard.range", { from, to, total }),
            previousPage: t("common.actions.back"),
            nextPage: t("common.actions.next"),
          }}
          />
        </div>
      </div>
    </div>
  );
}
