"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import api from "@/lib/api";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Sheet, SheetContent, SheetHeader, SheetTitle, Button } from "@restaurant-pos/ui";
import { RefreshCw } from "lucide-react";
import { ErrorState, LoadingState } from "@/components/common/PageStates";
import { Link } from "@/i18n/navigation";
import { useMoney } from "@/lib/format";
import { queryKeys, queryOptionsFor } from "@/lib/query/keys";
import { fetchFloors, fetchOrdersByTables } from "@/lib/tables/api";
import { liveStateForTable, liveTableStyles, type LiveTableState } from "@/lib/tables/live";
import type { NumericValue, OrderSummary } from "@/lib/tables/types";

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
import { useAuthStore } from "@/store/authStore";

const LEGEND: LiveTableState[] = ["available", "running", "ready", "paid", "reserved", "cleaning"];

export default function LiveTableView() {
  const t = useTranslations();
  const money = useMoney();
  const router = useRouter();
  const queryClient = useQueryClient();
  const branchId = useAuthStore((state) => state.user?.branchId);
  const [detailTableId, setDetailTableId] = useState<string | null>(null);

  const floorsQuery = useQuery({
    queryKey: queryKeys.tables.floors(branchId),
    queryFn: () => fetchFloors(branchId),
    ...queryOptionsFor("tables"),
  });
  const floors = useMemo(() => floorsQuery.data ?? [], [floorsQuery.data]);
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

  const detailTable = allTables.find((table) => table.id === detailTableId);
  const detailOrders = detailTableId ? (ordersByTable.get(detailTableId) ?? []) : [];

  const openTable = (tableId: string) => router.push(`/pos?table=${encodeURIComponent(tableId)}`);

  if (floorsQuery.isLoading) return <LoadingState label={t("common.states.loading")} />;
  if (floorsQuery.isError) return <ErrorState label={t("common.states.error")} />;

  return (
    <div className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-5">
      <div className="page-header">
        <div className="min-w-0">
          <h1 className="page-title">{t("tables.live.title")}</h1>
          <p className="mt-1 text-sm text-muted">{t("tables.live.subtitle")}</p>
        </div>
        <div className="toolbar">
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
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-[var(--radius-md)] border border-line bg-surface px-3 py-2.5">
        {LEGEND.map((state) => (
          <span key={state} className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-caption font-medium ${liveTableStyles(state)}`}>
            {t(`tables.live.${state}`)}
          </span>
        ))}
      </div>

      {floors.map((floor) => (
        <section key={floor.id} className="panel overflow-hidden">
          <div className="panel-header">
            <h2 className="section-title">{floor.name}</h2>
            <span className="text-caption text-muted">{floor.tables.length}</span>
          </div>
          <div className="panel-body">
            {floor.tables.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted">{t("common.states.empty")}</p>
            ) : (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-8 xl:grid-cols-11">
                {[...floor.tables]
                  .sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }))
                  .map((table) => {
                    const tableOrders = ordersByTable.get(table.id) ?? [];
                    const state = liveStateForTable(table, tableOrders);
                    const total = tableOrders.reduce((sum, order) => sum + Number(order.total || 0), 0);
                    return (
                      <div
                        key={table.id}
                        role="button"
                        tabIndex={0}
                        aria-label={`${t("tables.table", { number: table.number })} — ${t(`tables.live.${state}`)} — ${t("tables.live.orders", { count: tableOrders.length })}`}
                        onClick={() => setDetailTableId(table.id)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            setDetailTableId(table.id);
                          }
                        }}
                        className={`flex min-h-24 cursor-pointer flex-col justify-between rounded-[var(--radius-md)] border p-2.5 text-center shadow-sm transition hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${liveTableStyles(state)}`}
                      >
                        <div className="min-w-0 truncate text-xs font-semibold">
                          {t("tables.table", { number: table.number })}
                        </div>
                        <div className="mt-1 truncate text-[11px] font-medium opacity-80 sm:text-xs">
                          {t(`tables.live.${state}`)}
                        </div>
                        <div className="mt-0.5 truncate text-[11px] opacity-70">
                          {t("tables.capacity", { count: table.capacity })}
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-1 text-[11px] tabular-nums sm:text-xs">
                          <span className="rounded-full border border-current/30 bg-black/5 px-1.5 py-0.5">
                            {t("tables.live.orders", { count: tableOrders.length })}
                          </span>
                          {tableOrders.length > 0 ? <span>{money(total)}</span> : null}
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </section>
      ))}

      <Sheet open={!!detailTable} onOpenChange={(open) => !open && setDetailTableId(null)}>
        <SheetContent closeLabel={t("common.actions.close")}>
          <SheetHeader>
            <SheetTitle>
              {detailTable ? t("tables.table", { number: detailTable.number }) : ""}
            </SheetTitle>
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
