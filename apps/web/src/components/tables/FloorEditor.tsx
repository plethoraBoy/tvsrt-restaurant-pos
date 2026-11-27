"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { ConfirmationDialog } from "@/components/common/ConfirmationDialog";
import { EmptyState } from "@/components/common/PageStates";
import { groupForTable, isMergedGuest, ordersForTable } from "@/lib/tables/merge";
import {
  TABLE_STATUSES,
  type DiningTable,
  type Floor,
  type MergeGroup,
  type OrderSummary,
  type TableStatus,
} from "@/lib/tables/types";
import { movePosition, type GridPoint } from "@/lib/tables/layout";

function isTableStatus(value: string): value is TableStatus {
  return (TABLE_STATUSES as readonly string[]).includes(value);
}

const statusDot: Record<TableStatus, string> = {
  AVAILABLE: "bg-success",
  OCCUPIED: "bg-info",
  RESERVED: "bg-warning",
  CLEANING: "bg-danger",
  MERGED: "bg-primary",
};

const statusBadge: Record<TableStatus, string> = {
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
  onDelete,
}: FloorEditorProps) {
  const t = useTranslations();
  const [pendingDelete, setPendingDelete] = useState<DiningTable | null>(null);
  const tables = useMemo(() => floor?.tables ?? [], [floor]);
  const sortedTables = useMemo(
    () =>
      [...tables].sort((a, b) => {
        if (a.posY !== b.posY) return a.posY - b.posY;
        if (a.posX !== b.posX) return a.posX - b.posX;
        return a.number.localeCompare(b.number, undefined, { numeric: true, sensitivity: "base" });
      }),
    [tables]
  );

  if (!floor) {
    return <EmptyState label={t("common.states.empty")} />;
  }

  return (
    <div className="panel overflow-hidden">
      <div className="panel-header">
        <div className="min-w-0">
          <h2 className="section-title truncate">{floor.name}</h2>
          <p className="mt-1 text-sm text-muted">
            {t("tables.selection.count", { count: selectedIds.length })} · {tables.length} · {t("tables.editor.gridLabel")}
          </p>
        </div>
      </div>

      <div className="panel-body space-y-4">
        <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-md)] border border-line bg-surface/40 px-3 py-3">
          <span className="mr-1 text-xs font-semibold uppercase tracking-wide text-muted">
            {t("common.labels.status")}
          </span>
          {TABLE_STATUSES.map((status) => (
            <span key={status} className={statusBadge[status]}>
              {t(`tables.status.${status}`)}
            </span>
          ))}
        </div>

        {sortedTables.length === 0 ? (
          <div className="rounded-[var(--radius-lg)] border border-dashed border-line bg-surface/20 px-4 py-10 text-center text-sm text-muted">
            {t("common.states.empty")}
          </div>
        ) : (
          <div
            className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"
            role="grid"
            aria-label={t("tables.editor.gridLabel")}
            aria-busy={busy || undefined}
          >
            {sortedTables.map((table) => {
              const guest = isMergedGuest(groups, table.id);
              const group = groupForTable(groups, table.id);
              const primaryNumber = group
                ? tables.find((candidate) => candidate.id === group.primaryTableId)?.number ?? ""
                : "";
              const tableOrders = ordersForTable(orders, groups, table.id);
              const selected = selectedIds.includes(table.id);
              const displayStatus: TableStatus = guest ? "MERGED" : table.status;

              return (
                // `display: contents` keeps the card in the outer CSS grid while
                // giving the gridcell the row parent required by the ARIA pattern.
                <div key={table.id} role="row" className="contents">
                  <div
                    role="gridcell"
                    tabIndex={0}
                    aria-selected={selected}
                    className={`group relative flex min-w-0 flex-col rounded-[var(--radius-lg)] border bg-card p-4 text-left shadow-sm outline-none transition hover:border-primary/30 hover:shadow-md active:shadow-sm focus-visible:ring-2 focus-visible:ring-[var(--focus,var(--primary))] focus-visible:ring-offset-2 ${
                    selected
                      ? "border-primary ring-2 ring-primary/15"
                      : "border-line"
                  } ${guest ? "border-dashed" : ""}`}
                  onClick={(event) => onToggleSelect(table.id, event.shiftKey || event.ctrlKey || event.metaKey)}
                  aria-label={`${t("tables.table", { number: table.number })} — ${t("tables.editor.gridLabel")}`}
                  title={t("tables.editor.gridLabel")}
                  onKeyDown={(event) => {
                    if (event.target instanceof HTMLElement && event.target.closest("select, button, input, textarea")) return;
                    const direction = {
                      ArrowUp: "up",
                      ArrowDown: "down",
                      ArrowLeft: "left",
                      ArrowRight: "right",
                    }[event.key] as "up" | "down" | "left" | "right" | undefined;
                    if (direction) {
                      event.preventDefault();
                      if (!busy && !guest) onMove(table.id, movePosition(table, direction));
                      return;
                    }
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onToggleSelect(table.id, event.shiftKey || event.ctrlKey || event.metaKey);
                    }
                  }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${statusDot[displayStatus]}`} aria-hidden="true" />
                        <div
                          className="truncate text-base font-semibold text-foreground tabular-nums"
                          title={t("tables.table", { number: table.number })}
                        >
                          {t("tables.table", { number: table.number })}
                        </div>
                      </div>
                      <div className="mt-1 text-sm text-muted tabular-nums">
                        {t("tables.capacity", { count: table.capacity })}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="rounded-full border border-line bg-surface px-2 py-0.5 text-caption font-medium text-muted tabular-nums">
                        {t("tables.orders.count", { count: tableOrders.length })}
                      </span>
                      <button
                        type="button"
                        className="inline-flex size-11 items-center justify-center rounded-[var(--radius-md)] border border-line bg-surface text-muted outline-none transition hover:border-danger/30 hover:bg-danger/5 hover:text-danger active:bg-danger/10 focus-visible:ring-2 focus-visible:ring-[var(--focus,var(--primary))] disabled:cursor-not-allowed disabled:opacity-50"
                        aria-label={t("common.actions.delete")}
                        title={t("common.actions.delete")}
                        disabled={busy}
                        onClick={(event) => {
                          event.stopPropagation();
                          setPendingDelete(table);
                        }}
                      >
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M3 6h18" />
                          <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                          <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                          <line x1="10" x2="10" y1="11" y2="17" />
                          <line x1="14" x2="14" y1="11" y2="17" />
                        </svg>
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 min-h-5 text-xs">
                    {group ? (
                      <span className="font-medium text-primary">
                        {t("tables.merge.mergedInto", { number: primaryNumber })}
                      </span>
                    ) : (
                      <span className="text-muted">{t(`tables.status.${displayStatus}`)}</span>
                    )}
                  </div>

                  <div className="mt-4 flex min-w-0 flex-col gap-2" onClick={(event) => event.stopPropagation()}>
                    <label className="sr-only" htmlFor={`table-status-${table.id}`}>
                      {t("common.labels.status")}
                    </label>
                    <select
                      id={`table-status-${table.id}`}
                      className="control-input h-10 w-full min-w-0 px-3 text-sm"
                      value={displayStatus}
                      disabled={busy || guest}
                      onChange={(event) => {
                        const value = event.target.value;
                        if (isTableStatus(value)) onStatusChange(table.id, value);
                      }}
                    >
                      {TABLE_STATUSES.map((status) => (
                        <option key={status} value={status} disabled={status === "MERGED"}>
                          {t(`tables.status.${status}`)}
                        </option>
                      ))}
                    </select>
                    {guest ? null : (
                      <div className="grid grid-cols-4 gap-1" aria-label={t("tables.editor.gridLabel")}>
                        {(["up", "left", "right", "down"] as const).map((direction) => (
                          <button
                            key={direction}
                            type="button"
                            className="flex min-h-11 items-center justify-center rounded-[var(--radius-md)] border border-line bg-surface text-xs font-semibold text-muted outline-none transition hover:border-primary/40 hover:bg-accent hover:text-primary active:bg-primary/15 focus-visible:ring-2 focus-visible:ring-[var(--focus,var(--primary))] disabled:cursor-not-allowed disabled:opacity-40"
                            disabled={busy}
                            aria-label={`${t("tables.table", { number: table.number })} — ${direction}`}
                            data-testid={`table-move-${direction}-${table.id}`}
                            onClick={() => onMove(table.id, movePosition(table, direction))}
                          >
                            {{ up: "↑", left: "←", right: "→", down: "↓" }[direction]}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmationDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => { if (!open) setPendingDelete(null); }}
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
