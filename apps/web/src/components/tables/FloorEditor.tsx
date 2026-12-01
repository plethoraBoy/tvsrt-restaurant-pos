"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Button, Select } from "@restaurant-pos/ui";
import { RotateCw, Trash2 } from "lucide-react";
import { ConfirmationDialog } from "@/components/common/ConfirmationDialog";
import { EmptyState } from "@/components/common/PageStates";
import FloorPlanCanvas from "@/components/tables/FloorPlanCanvas";
import { FloorStats } from "@/components/tables/FloorToolbar";
import { useMoney } from "@/lib/format";
import { groupForTable, isMergedGuest, ordersForTable } from "@/lib/tables/merge";
import { floorToneForState, liveStateForTable } from "@/lib/tables/live";
import { isGridCoords, movePosition, type Direction, type GridPoint } from "@/lib/tables/layout";
import {
  TABLE_STATUSES,
  type DiningTable,
  type Floor,
  type MergeGroup,
  type OrderSummary,
  type TableStatus,
} from "@/lib/tables/types";

function isTableStatus(value: string): value is TableStatus {
  return (TABLE_STATUSES as readonly string[]).includes(value);
}

const toneBadge: Record<TableStatus, string> = {
  AVAILABLE: "status-badge status-success",
  OCCUPIED: "status-badge status-info",
  RESERVED: "status-badge status-warning",
  CLEANING: "status-badge status-danger",
  MERGED: "status-badge",
};

export interface FloorEditorProps {
  floor: Floor | undefined;
  groups: readonly MergeGroup[];
  orders: readonly OrderSummary[];
  selectedIds: readonly string[];
  busy: boolean;
  onToggleSelect: (tableId: string, additive: boolean) => void;
  onMove: (tableId: string, point: GridPoint) => void;
  onStatusChange: (tableId: string, status: TableStatus) => void;
  onRotate?: (tableId: string) => void;
  onDelete: (tableId: string) => void;
}

export function FloorEditor({
  floor,
  groups,
  orders,
  selectedIds,
  busy,
  onToggleSelect,
  onMove,
  onStatusChange,
  onRotate,
  onDelete,
}: FloorEditorProps) {
  const t = useTranslations();
  const money = useMoney();
  const [pendingDelete, setPendingDelete] = useState<DiningTable | null>(null);
  const tables = useMemo(() => floor?.tables ?? [], [floor]);
  const selectedTable = tables.find((table) => selectedIds.includes(table.id));
  const selectedOrders = selectedTable ? ordersForTable(orders, groups, selectedTable.id) : [];
  const group = selectedTable ? groupForTable(groups, selectedTable.id) : undefined;
  const primaryNumber = group
    ? tables.find((candidate) => candidate.id === group.primaryTableId)?.number ?? ""
    : "";
  const guest = selectedTable ? isMergedGuest(groups, selectedTable.id) : false;
  const displayStatus: TableStatus = selectedTable
    ? guest
      ? "MERGED"
      : selectedTable.status
    : "AVAILABLE";

  /**
   * Legacy grid floors move one cell per nudge; pixel floors move 10px so the
   * table visibly changes position.
   */
  const nudge = (table: DiningTable, direction: Direction) => {
    if (busy || isMergedGuest(groups, table.id)) return;
    if (isGridCoords(table)) {
      onMove(table.id, movePosition(table, direction));
      return;
    }
    const step = 10;
    onMove(table.id, {
      posX: Math.max(0, table.posX + (direction === "left" ? -step : direction === "right" ? step : 0)),
      posY: Math.max(0, table.posY + (direction === "up" ? -step : direction === "down" ? step : 0)),
    });
  };

  if (!floor) {
    return <EmptyState label={t("common.states.empty")} />;
  }

  return (
    <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start">
      <section className="panel min-w-0 overflow-hidden" aria-busy={busy || undefined}>
        <div className="panel-header flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <div className="min-w-0">
            <h2 className="section-title truncate">{floor.name}</h2>
            <FloorStats
              tables={tables.length}
              seats={tables.reduce((sum, table) => sum + table.capacity, 0)}
              className="mt-0.5 text-caption"
            />
          </div>
          <p className="max-w-md text-caption text-muted">{t("tables.editor.instructions")}</p>
        </div>
        <div className="panel-body">
          <FloorPlanCanvas
            tables={tables}
            selectedIds={selectedIds}
            mergedIds={new Set(groups.flatMap((mergeGroup) => mergeGroup.tableIds))}
            busy={busy}
            toneFor={(table) =>
              floorToneForState(
                liveStateForTable(table, ordersForTable(orders, groups, table.id)),
              )
            }
            statusFor={(table) =>
              t(
                `tables.status.${
                  isMergedGuest(groups, table.id) ? "MERGED" : table.status
                }`,
              )
            }
            totalFor={(table) => {
              const total = ordersForTable(orders, groups, table.id).reduce(
                (sum, order) => sum + Number(order.total || 0),
                0,
              );
              return total > 0 ? money(total) : null;
            }}
            onActivate={(tableId, additive) => onToggleSelect(tableId, additive)}
            onToggleSelect={(tableId, additive) => onToggleSelect(tableId, additive)}
            onMove={onMove}
            onNudge={nudge}
            label={t("tables.editor.gridLabel")}
            emptyLabel={t("common.states.empty")}
          />
        </div>
      </section>

      <aside className="panel min-w-0 xl:sticky xl:top-4">
        <div className="panel-header flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="section-title truncate">
              {selectedTable
                ? t("tables.table", { number: selectedTable.number })
                : t("tables.live.selectHint", { defaultValue: "Select a table" })}
            </h2>
            {selectedTable ? (
              <p className="mt-0.5 text-caption text-muted">
                {t("tables.capacity", { count: selectedTable.capacity })}
              </p>
            ) : null}
          </div>
          {selectedTable ? (
            <span className={toneBadge[displayStatus]}>{t(`tables.status.${displayStatus}`)}</span>
          ) : null}
        </div>
        <div className="panel-body space-y-3">
          {!selectedTable ? (
            <p className="text-sm text-muted">
              {t("tables.live.selectHint", { defaultValue: "Select a table" })}
            </p>
          ) : (
            <>
              {group ? (
                <p className="rounded-[var(--radius-md)] border border-primary/30 bg-primary-light px-2.5 py-1.5 text-caption font-medium text-primary">
                  {guest
                    ? t("tables.merge.mergedInto", { number: primaryNumber })
                    : t("tables.merge.primary")}
                </p>
              ) : null}

              <div className="space-y-1">
                <label
                  htmlFor={`table-status-${selectedTable.id}`}
                  className="text-caption font-medium text-muted"
                >
                  {t("common.labels.status")}
                </label>
                <Select
                  id={`table-status-${selectedTable.id}`}
                  value={displayStatus}
                  options={TABLE_STATUSES.map((status) => ({
                    id: status,
                    label: t(`tables.status.${status}`),
                    disabled: status === "MERGED",
                  }))}
                  disabled={busy || guest}
                  onChange={(value) => {
                    if (isTableStatus(value)) onStatusChange(selectedTable.id, value);
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <h3 className="text-caption font-semibold text-foreground">
                  {t("tables.live.currentOrder", { defaultValue: "Current order" })}
                </h3>
                {selectedOrders.length === 0 ? (
                  <p className="text-caption text-muted">{t("common.states.empty")}</p>
                ) : (
                  <ul className="divide-y divide-line rounded-[var(--radius-md)] border border-line">
                    {selectedOrders.map((order) => (
                      <li key={order.id} className="flex items-center justify-between gap-2 px-2.5 py-2">
                        <span className="min-w-0">
                          <span className="block truncate text-xs font-semibold">{order.orderNumber}</span>
                          <span className="block text-caption text-muted">
                            {t(`orders.statuses.${order.status}`)}
                          </span>
                        </span>
                        <span className="shrink-0 text-xs font-semibold tabular-nums">
                          {money(Number(order.total || 0))}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {onRotate ? (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={busy || guest}
                  onClick={() => onRotate?.(selectedTable.id)}
                >
                <RotateCw size={15} aria-hidden /> {t("tables.rotate", { defaultValue: "Rotate" })}
              </Button>
              ) : null}

              <Button
                type="button"
                variant="outline"
                className="w-full text-danger hover:border-danger/40 hover:bg-danger-bg"
                disabled={busy}
                onClick={() => setPendingDelete(selectedTable)}
              >
                <Trash2 size={15} aria-hidden /> {t("common.actions.delete")}
              </Button>
            </>
          )}
        </div>
      </aside>

      <ConfirmationDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        onConfirm={() => {
          if (pendingDelete) onDelete(pendingDelete.id);
          setPendingDelete(null);
        }}
        title={`${t("common.actions.delete")} ${t("tables.table", { number: pendingDelete?.number ?? "" })}?`}
        recordName={t("tables.table", { number: pendingDelete?.number ?? "" })}
        recordId={pendingDelete?.id ?? "—"}
        module={t("tables.title")}
        level="warning"
        confirmLabel={t("common.actions.delete")}
        cancelLabel={t("common.actions.cancel")}
        closeLabel={t("common.actions.close")}
        loading={busy}
      />
    </div>
  );
}

export default FloorEditor;
