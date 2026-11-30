"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { normalizeRoleName } from "@restaurant-pos/shared";
import { ArrowUpRight, Package, TrendingDown, TrendingUp } from "lucide-react";
import { Badge, Button, EmptyState, type DataTableColumn } from "@restaurant-pos/ui";
import { LocalizedDataTable as DataTable } from "@/components/common/LocalizedDataTable";
import { AreaChart, Area, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import CustomSections from "@/components/dashboard/CustomSections";
import api from "@/lib/api";
import { queryKeys, queryOptionsFor } from "@/lib/query/keys";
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
  StaffReportRow,
} from "@/lib/reports/types";
import type { Floor } from "@/lib/tables/types";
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

  const cards: Array<{ label: string; value: string | number }> = [
    {
      label: t("dashboard.cards.grossSales"),
      value: money(dashboard.data?.totalSales ?? 0),
    },
    { label: t("dashboard.cards.orders"), value: dashboard.data?.totalOrders ?? 0 },
    { label: t("dashboard.cards.averageOrder"), value: money(dashboard.data?.avgOrderValue ?? 0) },
    { label: t("dashboard.cards.pending"), value: dashboard.data?.pending ?? 0 },
    { label: t("dashboard.cards.completed"), value: dashboard.data?.completed ?? 0 },
    { label: t("dashboard.cards.cancelled"), value: dashboard.data?.cancelled ?? 0 },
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
      { id: "pos", navId: "posTerminal", count: dashboard.data?.totalOrders ?? "-" },
      { id: "orders", navId: "orderManagement", count: dashboard.data?.totalOrders ?? "-", note: t("dashboard.cards.orders") },
      { id: "kitchen", navId: "kitchenDisplaySystem", count: activeTickets.length, note: t("dashboard.cards.pending") },
      { id: "tables", navId: "tableManagement" },
      { id: "menu", navId: "menuEngineering" },
      { id: "inventory", navId: "inventoryDashboard" },
      { id: "customers", navId: "customerCrm" },
      { id: "reports", navId: "salesReports", count: money(dashboard.data?.totalSales ?? 0), note: t("dashboard.cards.grossSales") },
      { id: "branches", navId: "branchOverview", count: branches.data?.length ?? "-" },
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

  const revenueSeries = useMemo(
    () =>
      Object.entries(sales.data?.byDay ?? {})
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([day, value]) => ({ day: day.slice(5), value: Number(value) })),
    [sales.data],
  );

  const channelSeries = useMemo(() => {
    const breakdown = sales.data?.paymentBreakdown;
    // The Axum reports endpoint returns [{ method, total }]; older gateways
    // returned { METHOD: total }. Normalize both before rendering labels.
    const entries: Array<[string, number]> = Array.isArray(breakdown)
      ? breakdown.map((row: { method?: string; total?: number | string }) => [
          String(row.method ?? "UNKNOWN"),
          Number(row.total ?? 0),
        ])
      : Object.entries(breakdown ?? {}).map(([key, value]) => [key, Number(value)]);
    return entries
      .map(([key, value]) => ({ key, value }))
      .sort((a, b) => b.value - a.value);
  }, [sales.data]);

  const tableFloors = useQuery({
    queryKey: ["shell", "dashboard-floors", effectiveBranchId],
    queryFn: async () => (await api.get<Floor[]>("/floors", { params: { branchId: effectiveBranchId || undefined } })).data,
    staleTime: 30_000,
  });
  const tableStats = useMemo(() => {
    const tables = (tableFloors.data ?? []).flatMap((floor) => floor.tables ?? []);
    return {
      total: tables.length,
      occupied: tables.filter((table) => table.status === "OCCUPIED" || table.status === "MERGED").length,
      reserved: tables.filter((table) => table.status === "RESERVED").length,
      cleaning: tables.filter((table) => table.status === "CLEANING").length,
    };
  }, [tableFloors.data]);

  const staffOnShift = useQuery({
    queryKey: ["shell", "dashboard-staff", effectiveBranchId],
    queryFn: async () => (await api.get<StaffReportRow[]>("/reports/staff")).data,
    staleTime: 60_000,
  });

  const datePresets = [
    { id: "today", label: t("dashboard.ranges.today"), days: 1 },
    { id: "7d", label: t("dashboard.ranges.7d"), days: 7 },
    { id: "30d", label: t("dashboard.ranges.30d"), days: 30 },
    { id: "90d", label: t("dashboard.ranges.90d"), days: 90 },
  ];
  const activePreset = datePresets.find(
    (preset) => defaultReportRange(preset.days).from === filters.from && defaultReportRange(preset.days).to === filters.to,
  )?.id;

  const heroDelta = comparison.sales.delta;
  const sparkValues = revenueSeries.map((point) => point.value);

  return (
    <div className="sv-dashboard space-y-5">
      <header className="sv-page-head">
        <div className="min-w-0">
          <p className="sv-eyebrow">{t("dashboard.eyebrow", { defaultValue: "Overview" })}</p>
          <h1 className="sv-page-title">{t("dashboard.title")}</h1>
          <p className="sv-page-subtitle">{t("dashboard.subtitle")}</p>
        </div>
        <div className="sv-dashboard-toolbar" role="group" aria-label={t("common.actions.filter")}>
          <div className="sv-segmented" role="group" aria-label={t("reports.fields.dateRange")}>
            {datePresets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="sv-segmented__item"
                data-selected={activePreset === preset.id ? "true" : undefined}
                aria-pressed={activePreset === preset.id}
                onClick={() => setFilters({ ...filters, ...defaultReportRange(preset.days) })}
              >
                {preset.label}
              </button>
            ))}
          </div>
          <label className="sv-toolbar-field">
            <span className="sr-only">{t("reports.fields.branch")}</span>
            <select
              className="control-input"
              value={effectiveBranchId}
              disabled={branchLocked}
              onChange={(event) => {
                if (branchLocked) return;
                setFilters({ ...filters, branchId: event.target.value });
              }}
            >
              <option value="">{t("common.labels.allBranches")}</option>
              {branchOptions.map((branch) => (
                <option key={branch.id} value={branch.id}>{branch.name}</option>
              ))}
            </select>
          </label>
          <label className="sv-toolbar-field">
            <span className="sr-only">{t("reports.fields.category")}</span>
            <select
              className="control-input"
              value={filters.categoryId}
              onChange={(event) => setFilters({ ...filters, categoryId: event.target.value })}
            >
              <option value="">{t("reports.fields.allCategories")}</option>
              {(categories.data ?? []).map((category) => (
                <option key={category.id} value={category.id}>{localizedName(category)}</option>
              ))}
            </select>
          </label>
          <span className="sv-toolbar-range tabular-nums">{filters.from} to {filters.to}</span>
        </div>
      </header>

      {dashboard.isLoading ? (
        <div className="sv-bento" aria-hidden="true">
          {[4, 2, 2, 2, 2, 8, 4, 4, 4, 4, 4, 12].map((span, index) => (
            <div key={index} className="sv-skeleton" style={{ gridColumn: `span ${span}`, minHeight: index < 5 ? 132 : 200 }} />
          ))}
        </div>
      ) : null}

      {dashboard.isError ? (
        <EmptyState
          tone="danger"
          title={t("common.states.error")}
          description={t("dashboard.errorDescription", { defaultValue: "Sales figures could not be loaded for this range." })}
          action={<Button onClick={() => dashboard.refetch()}>{t("common.actions.retry")}</Button>}
        />
      ) : null}

      {dashboard.data ? (
        <div className="sv-bento">
          <section className="sv-bento-card sv-bento-card--hero sv-span-4" aria-label={t("dashboard.cards.grossSales")}>
            <div className="sv-card-top">
              <span className="sv-card-label">{t("dashboard.cards.grossSales")}</span>
              <DeltaChip delta={heroDelta} />
            </div>
            <p className="sv-metric tabular-nums">{money(dashboard.data.totalSales)}</p>
            <Sparkline values={sparkValues} />
            <p className="sv-card-note">{t("reports.comparison.previous")}: {money(comparison.sales.previous)}</p>
          </section>

          {[
            { label: t("dashboard.cards.orders"), value: dashboard.data.totalOrders, icon: "orders" },
            { label: t("dashboard.cards.averageOrder"), value: money(dashboard.data.avgOrderValue), icon: "avg" },
            { label: t("dashboard.cards.pending"), value: dashboard.data.pending, icon: "pending" },
            { label: t("dashboard.cards.completed"), value: dashboard.data.completed, icon: "completed" },
          ].map((card) => (
            <section key={card.label} className="sv-bento-card sv-span-2" aria-label={card.label}>
              <div className="sv-card-top"><span className="sv-card-label">{card.label}</span></div>
              <p className="sv-metric sv-metric--sm tabular-nums">{card.value}</p>
              <span className="sv-card-accent" aria-hidden />
            </section>
          ))}

          <section className="sv-bento-card sv-span-8" aria-label={t("reports.comparison.title")}>
            <div className="sv-card-head">
              <div>
                <h2 className="sv-card-title">{t("dashboard.sections.revenue", { defaultValue: "Revenue over time" })}</h2>
                <p className="sv-card-note">{t("dashboard.revenueNote", { defaultValue: "Daily sales for the selected range" })}</p>
              </div>
              <Badge tone="success">{formatComparisonDelta(heroDelta ?? 0)}</Badge>
            </div>
            <div className="h-56 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={revenueSeries} margin={{ top: 8, right: 4, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="svRevenue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.26} />
                      <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: "var(--muted)" }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: "var(--muted)" }} tickLine={false} axisLine={false} width={56} />
                  <Tooltip
                    contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "var(--radius-md)", color: "var(--foreground)" }}
                    formatter={(value) => [money(Number(value)), t("dashboard.cards.grossSales")]}
                  />
                  <Area type="monotone" dataKey="value" stroke="var(--primary)" strokeWidth={2} fill="url(#svRevenue)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="sv-bento-card sv-span-4" aria-label={t("dashboard.sections.channels", { defaultValue: "Orders by channel" })}>
            <div className="sv-card-head">
              <h2 className="sv-card-title">{t("dashboard.sections.channels", { defaultValue: "Orders by channel" })}</h2>
            </div>
            {channelSeries.length ? (
              <ul className="sv-channel-list">
                {channelSeries.slice(0, 5).map((channel) => {
                  const share = channelSeries.reduce((sum, entry) => sum + entry.value, 0) || 1;
                  return (
                    <li key={channel.key}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate capitalize">{t(`reports.channels.${channel.key}`, { defaultValue: channel.key })}</span>
                        <span className="tabular-nums font-semibold">{money(channel.value)}</span>
                      </div>
                      <div className="sv-meter"><span style={{ width: `${Math.max(2, (channel.value / share) * 100)}%` }} /></div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState compact title={t("dashboard.empty")} />
            )}
          </section>

          <section className="sv-bento-card sv-span-4" aria-label={t("dashboard.sections.topProducts")}>
            <div className="sv-card-head">
              <h2 className="sv-card-title">{t("dashboard.sections.topProducts")}</h2>
              <Button asChild variant="ghost" size="sm">
                <Link href="/menu">{t("common.actions.viewAll")}<ArrowUpRight size={14} aria-hidden /></Link>
              </Button>
            </div>
            {(dashboard.data.bestSellers ?? []).length ? (
              <ol className="sv-rank-list">
                {(dashboard.data.bestSellers ?? []).slice(0, 5).map((item, index) => (
                  <li key={`${item.name}-${index}`}>
                    <span className="sv-rank">{index + 1}</span>
                    <span className="min-w-0 flex-1 truncate">{item.name}</span>
                    <span className="tabular-nums font-semibold">{item.qty}x</span>
                  </li>
                ))}
              </ol>
            ) : (
              <EmptyState compact title={t("dashboard.empty")} />
            )}
          </section>

          <section className="sv-bento-card sv-span-4" aria-label={t("dashboard.sections.tables", { defaultValue: "Table occupancy" })}>
            <div className="sv-card-head">
              <h2 className="sv-card-title">{t("dashboard.sections.tables", { defaultValue: "Table occupancy" })}</h2>
              <Button asChild variant="ghost" size="sm">
                <Link href="/tables">{t("common.actions.viewAll")}<ArrowUpRight size={14} aria-hidden /></Link>
              </Button>
            </div>
            <div className="sv-heatmap" role="img" aria-label={`${tableStats.occupied} of ${tableStats.total} tables occupied`}>
              {(tableFloors.data ?? []).flatMap((floor) => floor.tables ?? []).slice(0, 32).map((table) => (
                <span key={table.id} className="sv-heat-cell" data-status={table.status} title={`${table.number} Â· ${table.status}`} />
              ))}
            </div>
            <div className="sv-legend">
              <span><i data-status="OCCUPIED" />{tableStats.occupied} {t("tables.statuses.OCCUPIED", { defaultValue: "occupied" })}</span>
              <span><i data-status="RESERVED" />{tableStats.reserved} {t("tables.statuses.RESERVED", { defaultValue: "reserved" })}</span>
              <span><i data-status="CLEANING" />{tableStats.cleaning} {t("tables.statuses.CLEANING", { defaultValue: "cleaning" })}</span>
            </div>
          </section>

          <section className="sv-bento-card sv-span-4" aria-label={t("kitchen.title")}>
            <div className="sv-card-head">
              <h2 className="sv-card-title">{t("kitchen.title")}</h2>
              <Badge tone={activeTickets.length ? "warning" : "success"}>{activeTickets.length}</Badge>
            </div>
            {activeTickets.length ? (
              <ul className="sv-queue-list">
                {activeTickets.slice(0, 4).map((ticket) => (
                  <li key={ticket.id}>
                    <span className="sv-queue-dot" data-tone={getStatusKey(ticket)} aria-hidden />
                    <span className="min-w-0 flex-1 truncate">#{ticket.order?.orderNumber ?? ticket.orderId}</span>
                    <span className="text-muted">{t(`kitchen.stations.${getStationKey(ticket.station)}`)}</span>
                    <span className="tabular-nums text-muted">{formatTime(ticket.createdAt)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                compact
                title={t("kitchen.empty")}
                description={t("dashboard.emptyDescription", { defaultValue: "New tickets appear here as soon as an order is placed." })}
              />
            )}
          </section>

          <section className="sv-bento-card sv-span-4" aria-label={t("dashboard.sections.lowStock")}>
            <div className="sv-card-head">
              <h2 className="sv-card-title">{t("dashboard.sections.lowStock")}</h2>
              <span className="sv-card-icon" aria-hidden><Package size={16} /></span>
            </div>
            {(dashboard.data.lowStock ?? []).length ? (
              <ul className="sv-rank-list">
                {(dashboard.data.lowStock ?? []).slice(0, 5).map((item, index) => (
                  <li key={item.id ?? index}>
                    <span className="min-w-0 flex-1 truncate">{localizedName(item.ingredient)}</span>
                    <Badge tone="danger" className="tabular-nums">{String(item.quantity)} {item.ingredient?.unit ?? ""}</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState compact title={t("dashboard.none")} />
            )}
          </section>

          <section className="sv-bento-card sv-span-4" aria-label={t("dashboard.sections.staff", { defaultValue: "Staff on shift" })}>
            <div className="sv-card-head">
              <h2 className="sv-card-title">{t("dashboard.sections.staff", { defaultValue: "Staff on shift" })}</h2>
              <Badge tone="info">{staffOnShift.data?.filter((member) => member.active).length ?? "-"}</Badge>
            </div>
            {staffOnShift.data?.some((member) => member.active) ? (
              <ul className="sv-rank-list">
                {staffOnShift.data.filter((member) => member.active).slice(0, 5).map((member, index) => (
                  <li key={member.id ?? index}>
                    <span className="sv-avatar-xs" aria-hidden>{member.name.slice(0, 1)}</span>
                    <span className="min-w-0 flex-1 truncate">{member.name}</span>
                    <span className="text-muted truncate">{member.role?.name ?? ""}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState compact title={t("dashboard.none")} />
            )}
          </section>

          <section className="sv-bento-card sv-span-12" aria-label={t("app.shell.quickActions")}>
            <div className="sv-card-head">
              <h2 className="sv-card-title">{t("app.shell.quickActions")}</h2>
              <span className="sv-card-note">{t("dashboard.quickNote", { defaultValue: "Jump straight into today's work" })}</span>
            </div>
            <ul className="sv-action-tiles">
              {moduleCards.map((card) => {
                const Icon = card.icon;
                return (
                  <li key={card.id}>
                    <Link
                      href={card.href}
                      data-testid={`module-card-${card.id}`}
                      className="sv-action-tile"
                    >
                      <span className="sv-action-tile__icon"><Icon size={18} aria-hidden /></span>
                      <span className="min-w-0 flex-1 truncate">{card.label}</span>
                      {card.count !== undefined ? (
                        <span className="sv-action-tile__count tabular-nums">
                          {card.note ? `${card.note}: ` : ""}{card.count}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="sv-bento-card sv-span-12" aria-label={t("dashboard.sections.transactions")}>
            <div className="sv-card-head">
              <h2 className="sv-card-title">{t("dashboard.sections.transactions")}</h2>
            </div>
            <DataTable<DashboardReport["recent"][number]>
              data={dashboard.data.recent ?? []}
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
                    cell: (order) => <span className="font-semibold tabular-nums">{money(Number(order.total))}</span>,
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
                    cell: (order) => <span className="text-muted tabular-nums">{formatTime(order.createdAt)}</span>,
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
          </section>
        </div>
      ) : null}

      <CustomSections />
    </div>
  );
}

function DeltaChip({ delta }: { delta: number | null }) {
  const t = useTranslations();
  if (delta === null) {
    return <span className="sv-delta sv-delta--neutral">{t("reports.labels.noComparison")}</span>;
  }
  const down = delta < 0;
  return (
    <span className={down ? "sv-delta sv-delta--down" : "sv-delta sv-delta--up"}>
      {down ? <TrendingDown size={12} aria-hidden /> : <TrendingUp size={12} aria-hidden />}
      <span className="tabular-nums">{formatComparisonDelta(delta)}</span>
    </span>
  );
}

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return <div className="sv-sparkline" aria-hidden />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const points = values
    .map((value, index) => `${(index / (values.length - 1)) * 100},${28 - ((value - min) / range) * 24}`)
    .join(" ");
  return (
    <svg className="sv-sparkline" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden>
      <polyline points={points} fill="none" stroke="var(--primary)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
