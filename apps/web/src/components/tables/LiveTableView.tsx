"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Sheet, SheetContent, SheetHeader, SheetTitle, Button } from "@restaurant-pos/ui";
import { CheckCircle2, Clock3, RefreshCw, Search } from "lucide-react";
import api from "@/lib/api";
import TableFigure, { type TableFigureTone } from "@/components/tables/TableFigure";
import { ErrorState, LoadingState } from "@/components/common/PageStates";
import { Link } from "@/i18n/navigation";
import { useMoney } from "@/lib/format";
import { getElapsedMinutes } from "@/lib/kitchen/tickets";
import { queryKeys, queryOptionsFor } from "@/lib/query/keys";
import { fetchFloors, fetchOrdersByTables } from "@/lib/tables/api";
import { liveStateForTable, type LiveTableState } from "@/lib/tables/live";
import type { NumericValue, OrderSummary } from "@/lib/tables/types";
import { useAuthStore } from "@/store/authStore";

interface OrderItemDetail {
  id: string;
  quantity: number;
  total: NumericValue;
  variantName?: string | null;
  menuItem?: { name?: string } | null;
}

interface OrderWithItems {
  items?: OrderItemDetail[] | null;
}

const CLOSED_STATUSES = new Set(["COMPLETED", "CANCELLED", "REFUNDED"]);

const toneFor: Record<LiveTableState, TableFigureTone> = {
  available: "free",
  running: "running",
  ready: "ready",
  paid: "done",
  reserved: "reserved",
  cleaning: "cleaning",
};

/** One order in the table sheet, including the items that were ordered. */
function TableOrderCard({ order }: { order: OrderSummary }) {
  const t = useTranslations();
  const money = useMoney();
  const detail = useQuery({
    queryKey: queryKeys.orders.detail(order.id),
    queryFn: async () => (await api.get<OrderWithItems>(`/orders/${order.id}`)).data,
    ...queryOptionsFor("orders"),
  });
  const items = detail.data?.items ?? [];

  return (
    <div className="rounded-[var(--radius-md)] border border-line p-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">{order.orderNumber}</div>
          <div className="text-caption text-muted">
            {t(`orders.statuses.${order.status}`)} · {t("tables.live.orders", { count: order.itemCount })}
          </div>
        </div>
        <span className="shrink-0 text-sm font-semibold tabular-nums">{money(Number(order.total || 0))}</span>
      </div>
      {detail.isLoading ? (
        <p className="mt-2 text-caption text-muted">{t("common.states.loading")}</p>
      ) : null}
      {items.length > 0 ? (
        <ul className="mt-2 divide-y divide-line text-caption">
          {items.map((item) => (
            <li key={item.id} className="flex justify-between gap-2 py-1">
              <span className="min-w-0 text-foreground">
                {item.menuItem?.name ?? "—"} × {item.quantity}
                {item.variantName ? ` (${item.variantName})` : ""}
              </span>
              <span className="shrink-0 tabular-nums">{money(Number(item.total || 0))}</span>
            </li>
          ))}
        </ul>
      ) : detail.isSuccess ? (
        <p className="mt-2 text-caption text-muted">{t("common.states.empty")}</p>
      ) : null}
    </div>
  );
}

export default function LiveTableView() {
  const t = useTranslations();
  const money = useMoney();
  const router = useRouter();
  const queryClient = useQueryClient();
  const branchId = useAuthStore((state) => state.user?.branchId);
  const [detailTableId, setDetailTableId] = useState<string | null>(null);
  const [floorId, setFloorId] = useState<string>();
  const [search, setSearch] = useState("");
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const floorsQuery = useQuery({
    queryKey: queryKeys.tables.floors(branchId),
    queryFn: () => fetchFloors(branchId),
    ...queryOptionsFor("tables"),
  });
  const floors = useMemo(() => floorsQuery.data ?? [], [floorsQuery.data]);
  const activeFloor = floors.find((floor) => floor.id === floorId) ?? floors[0];
  const allTables = useMemo(() => floors.flatMap((floor) => floor.tables), [floors]);
  const tableIds = useMemo(() => allTables.map((table) => table.id), [allTables]);
  const ordersQuery = useQuery({
    queryKey: queryKeys.tables.byTables(tableIds),
    queryFn: () => fetchOrdersByTables(tableIds),
    enabled: tableIds.length > 0,
    ...queryOptionsFor("tables"),
  });
  const orders = useMemo(() => ordersQuery.data ?? [], [ordersQuery.data]);

  const ordersByTable = useMemo(() => {
    const map = new Map<string, OrderSummary[]>();
    for (const order of orders) {
      if (!order.tableId) continue;
      const list = map.get(order.tableId) ?? [];
      list.push(order);
      map.set(order.tableId, list);
    }
    return map;
  }, [orders]);

  const visibleTables = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (activeFloor?.tables ?? [])
      .filter((table) => table.number.toLowerCase().includes(query))
      .sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }));
  }, [activeFloor, search]);

  const detailTable = allTables.find((table) => table.id === detailTableId);
  const detailOrders = detailTableId ? (ordersByTable.get(detailTableId) ?? []) : [];

  const openTable = (tableId: string) => router.push(`/pos?table=${encodeURIComponent(tableId)}`);

  const statusChip = (state: LiveTableState, tableOrders: OrderSummary[]) => {
    if (state === "running") {
      const startedAt = tableOrders
        .filter((order) => !CLOSED_STATUSES.has(order.status.toUpperCase()))
        .reduce((oldest, order) => Math.min(oldest, Date.parse(order.createdAt) || Number.MAX_SAFE_INTEGER), Number.MAX_SAFE_INTEGER);
      const minutes = Number.isFinite(startedAt) ? getElapsedMinutes(now, startedAt) : 0;
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-warning/15 px-2 py-0.5 text-[11px] font-medium text-warning">
          <Clock3 size={11} aria-hidden /> {t("kitchen.minutes", { count: minutes })}
        </span>
      );
    }
    if (state === "available") return null;
    const config: Partial<Record<LiveTableState, { label: string; className: string }>> = {
      ready: { label: t("orders.statuses.READY"), className: "bg-warning/15 text-warning" },
      paid: { label: t("orders.statuses.SERVED"), className: "bg-success/15 text-success" },
      reserved: { label: t("tables.live.reserved"), className: "bg-muted text-muted-foreground" },
      cleaning: { label: t("tables.live.cleaning"), className: "bg-muted text-muted-foreground" },
    };
    const chip = config[state];
    if (!chip) return null;
    return (
      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${chip.className}`}>
        {state === "ready" || state === "paid" ? <CheckCircle2 size={11} aria-hidden /> : null}
        {chip.label}
      </span>
    );
  };

  if (floorsQuery.isLoading) return <LoadingState label={t("common.states.loading")} />;
  if (floorsQuery.isError) return <ErrorState label={t("common.states.error")} />;

  return (
    <div className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-5">
      <div className="page-header">
        <div className="min-w-0">
          <h1 className="page-title">{t("tables.live.title")}</h1>
          <p className="mt-1 text-sm text-muted">{t("tables.live.subtitle")}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-md)] border border-line bg-surface px-3 py-2.5">
        <label htmlFor="live-floor" className="text-caption font-medium text-muted">
          {t("tables.editor.floor")}
        </label>
        <select
          id="live-floor"
          className="control-input h-10 min-w-40 px-3 text-sm"
          value={activeFloor?.id ?? ""}
          onChange={(event) => setFloorId(event.target.value)}
          disabled={floors.length === 0}
        >
          {floors.map((floor) => (
            <option key={floor.id} value={floor.id}>
              {floor.name}
            </option>
          ))}
        </select>
        <label htmlFor="live-search" className="sr-only">
          {t("common.actions.search")}
        </label>
        <div className="relative min-w-48 flex-1 sm:max-w-xs">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
          <input
            id="live-search"
            className="control-input h-10 w-full pl-8 pr-3 text-sm"
            placeholder={t("common.actions.search")}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            void queryClient.invalidateQueries({ queryKey: queryKeys.tables.all() });
          }}
        >
          <RefreshCw size={14} aria-hidden /> {t("tables.live.refresh")}
        </Button>
        <Button type="button" asChild size="sm">
          <Link href="/tables">{t("tables.actions.editor")}</Link>
        </Button>
      </div>

      <section className="panel overflow-hidden">
        <div className="panel-header">
          <h2 className="section-title">{activeFloor?.name ?? t("common.states.empty")}</h2>
          <span className="text-caption text-muted tabular-nums">{visibleTables.length}</span>
        </div>
        <div className="panel-body">
          {visibleTables.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted">{t("common.states.empty")}</p>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-7">
              {visibleTables.map((table) => {
                const tableOrders = ordersByTable.get(table.id) ?? [];
                const state = liveStateForTable(table, tableOrders);
                const total = tableOrders.reduce((sum, order) => sum + Number(order.total || 0), 0);
                return (
                  <button
                    key={table.id}
                    type="button"
                    className="flex min-h-28 items-center justify-center rounded-[var(--radius-md)] border border-transparent outline-none transition-colors hover:border-line focus-visible:ring-2 focus-visible:ring-primary"
                    aria-label={`${t("tables.table", { number: table.number })} — ${t(`tables.live.${state}`)} — ${t("tables.live.orders", { count: tableOrders.length })}`}
                    onClick={() => setDetailTableId(table.id)}
                  >
                    <div className="flex flex-col items-center gap-1">
                      <TableFigure number={table.number} tone={toneFor[state]} chip={statusChip(state, tableOrders)} />
                      {tableOrders.length > 0 ? (
                        <span className="text-[11px] font-semibold tabular-nums text-muted">{money(total)}</span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <Sheet open={!!detailTable} onOpenChange={(open) => !open && setDetailTableId(null)}>
        <SheetContent closeLabel={t("common.actions.close")}>
          <SheetHeader>
            <SheetTitle>{detailTable ? t("tables.table", { number: detailTable.number }) : ""}</SheetTitle>
          </SheetHeader>
          <div className="space-y-3 p-4">
            {detailOrders.length === 0 ? (
              <p className="text-sm text-muted">{t("common.states.empty")}</p>
            ) : (
              detailOrders.map((order) => <TableOrderCard key={order.id} order={order} />)
            )}
            <div className="flex gap-2 pt-2">
              <Button type="button" className="flex-1" onClick={() => detailTable && openTable(detailTable.id)}>
                {t("tables.live.addOrder")}
              </Button>
              <Button type="button" variant="outline" className="flex-1" asChild>
                <Link href="/orders">{t("tables.live.viewOrders")}</Link>
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
