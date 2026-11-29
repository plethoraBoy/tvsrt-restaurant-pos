"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { normalizeRoleName } from "@restaurant-pos/shared";
import { ArrowUpRight, Package, TrendingDown, TrendingUp } from "lucide-react";
import { Alert, Badge, Button, Spinner, type DataTableColumn } from "@restaurant-pos/ui";
import { LocalizedDataTable as DataTable } from "@/components/common/LocalizedDataTable";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { DeckEmpty, DeckHead, DeckMetric, DeckPanel, DeckStatus } from "@/components/deck";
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
    <div className="deck-wrap space-y-5">
      <DeckHead
        title={t("dashboard.title")}
        description={t("dashboard.subtitle")}
        actions={
          <>
            <DeckStatus tone="ready">{t("dashboard.liveStatus")}</DeckStatus>
            <span className="tabular-nums text-xs text-muted">{filters.from} → {filters.to}</span>
          </>
        }
      />

      <DeckPanel bodyClassName="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
        {cards.map((card) => (
          <DeckMetric key={card.label} label={card.label} value={card.value} />
        ))}
      </DeckPanel>

      <DeckPanel title={t("common.actions.filter")}>
        <div className="deck-grid">
          <label className="deck-span-3 flex min-w-0 flex-col gap-1">
            <span className="field-label">{t("reports.fields.from")}</span>
            <input
              type="date"
              className="control-input w-full min-w-0"
              value={filters.from}
              onChange={(event) => setFilters({ ...filters, from: event.target.value })}
            />
          </label>
          <label className="deck-span-3 flex min-w-0 flex-col gap-1">
            <span className="field-label">{t("reports.fields.to")}</span>
            <input
              type="date"
              className="control-input w-full min-w-0"
              value={filters.to}
              onChange={(event) => setFilters({ ...filters, to: event.target.value })}
            />
          </label>
          <label className="deck-span-3 flex min-w-0 flex-col gap-1">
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
          <label className="deck-span-3 flex min-w-0 flex-col gap-1">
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
      </DeckPanel>

      <section aria-label={t("app.shell.quickActions")} className="deck-panel">
        <div className="deck-panel__head">
          <h2 className="deck-panel__title">{t("app.shell.quickActions")}</h2>
        </div>
        <div className="deck-panel__body">
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            {moduleCards.map((card) => {
              const Icon = card.icon;
              return (
                <li key={card.id}>
                  <Link
                    href={card.href}
                    data-testid={`module-card-${card.id}`}
                    className="inline-flex min-h-8 items-center gap-2 text-xs font-medium text-foreground hover:text-accent"
                  >
                    <Icon size={14} aria-hidden />
                    <span>{card.label}</span>
                    {card.count !== undefined ? (
                      <span className="text-muted tabular-nums">
                        {card.note ? `${card.note}: ` : ""}{card.count}
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <CustomSections />

      {dashboard.isLoading ? (
        <div role="status" className="deck-panel flex items-center gap-2.5 p-4 text-sm text-muted">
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

      <div className="deck-grid">
        <DeckPanel
          className="deck-span-7"
          title={t("reports.comparison.title")}
          actions={<Badge>{t("dashboard.comparison")}</Badge>}
        >
          <div className="grid gap-3 sm:grid-cols-3">
            {comparisonItems.map((item) => {
              const down = item.metric.delta !== null && item.metric.delta < 0;
              return (
                <div key={item.label} className="min-w-0">
                  <DeckMetric
                    label={item.label}
                    value={item.asMoney ? money(item.metric.current) : item.metric.current}
                    note={`${t("reports.comparison.previous")}: ${
                      item.asMoney ? money(item.metric.previous) : item.metric.previous
                    }`}
                  />
                  <div
                    className={`mt-2 flex items-center gap-1 text-xs font-semibold tabular-nums ${
                      item.metric.delta === null
                        ? "text-muted"
                        : down
                          ? "text-danger"
                          : "text-success"
                    }`}
                  >
                    {item.metric.delta === null ? null : down ? (
                      <TrendingDown size={13} aria-hidden />
                    ) : (
                      <TrendingUp size={13} aria-hidden />
                    )}
                    {item.metric.delta === null
                      ? t("reports.labels.noComparison")
                      : formatComparisonDelta(item.metric.delta)}
                  </div>
                </div>
              );
            })}
          </div>
        </DeckPanel>

        <DeckPanel
          className="deck-span-5"
          title={t("dashboard.sections.lowStock")}
          actions={
            <span className="grid size-8 shrink-0 place-items-center rounded-[var(--radius-md)] bg-warning-bg text-warning">
              <Package size={16} aria-hidden />
            </span>
          }
        >
          {dashboard.data?.lowStock?.length ? (
            <table className="deck-ledger">
              <thead>
                <tr>
                  <th>{t("reports.labels.items")}</th>
                  <th className="num">{t("reports.cards.lowStock")}</th>
                </tr>
              </thead>
              <tbody>
                {(dashboard.data?.lowStock ?? []).map((item) => (
                  <tr key={item.id}>
                    <td className="truncate font-medium">{localizedName(item.ingredient)}</td>
                    <td className="num">
                      <Badge tone="danger" className="shrink-0 tabular-nums">
                        {String(item.quantity)} {item.ingredient?.unit ?? ""}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <DeckEmpty title={t("dashboard.none")} />
          )}
        </DeckPanel>
      </div>

      <DeckPanel
        eyebrow={`${t("dashboard.kot")} · ${t("kitchen.filters.summary", { count: activeTickets.length })}`}
        title={t("kitchen.title")}
        actions={
          <Button asChild variant="outline" size="sm" className="h-9 shrink-0 text-xs">
            <Link href="/kitchen">
              {t("kitchen.title")}
              <ArrowUpRight size={14} aria-hidden />
            </Link>
          </Button>
        }
      >
        {activeTickets.length === 0 ? (
          <DeckEmpty title={t("kitchen.empty")} />
        ) : (
          <div className="deck-timeline">
            {activeTickets.slice(0, 4).map((ticket) => {
              const status = getStatusKey(ticket);
              const station = getStationKey(ticket.station);
              return (
                <div className="deck-timeline__item" key={ticket.id}>
                  <span className="deck-timeline__time">{formatTime(ticket.createdAt)}</span>
                  <span className="deck-timeline__dot" aria-hidden />
                  <Link href="/kitchen" className="block min-w-0 hover:text-accent">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">
                        {t("kitchen.labels.order", {
                          number: ticket.order?.orderNumber ?? ticket.orderId,
                        })}
                      </span>
                      <DeckStatus tone={status === "ready" ? "ready" : "pending"}>
                        {t(`kitchen.status.${status}`)}
                      </DeckStatus>
                      <span className="text-muted">{t(`kitchen.stations.${station}`)}</span>
                    </div>
                    <div className="text-muted">
                      {(ticket.order?.items ?? []).slice(0, 3).map((item) => (
                        <span key={item.id} className="mr-3">
                          <span className="font-semibold tabular-nums text-foreground">{item.quantity}×</span>{" "}
                          {item.menuItem ? localizedName(item.menuItem) : t("common.labels.items")}
                        </span>
                      ))}
                      {(ticket.order?.items?.length ?? 0) > 3 ? (
                        <span>+{(ticket.order?.items?.length ?? 0) - 3}</span>
                      ) : null}
                    </div>
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </DeckPanel>

      <div className="deck-grid">
        <DeckPanel className="deck-span-4" title={t("dashboard.sections.topProducts")}>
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
        </DeckPanel>

        <DeckPanel className="deck-span-8" title={t("dashboard.sections.transactions")} flush>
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
        </DeckPanel>
      </div>
    </div>
  );
}
