"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button } from "@restaurant-pos/ui";
import { Plus } from "lucide-react";
import { DeckEmpty, DeckHead, DeckPanel, DeckSegmented, DeckStatus } from "@/components/deck";
import AddTableDialog from "@/components/tables/AddTableDialog";
import FloorEditor from "@/components/tables/FloorEditor";
import MergeTransferPanel from "@/components/tables/MergeTransferPanel";
import SplitBillingPanel from "@/components/tables/SplitBillingPanel";
import { ErrorState, LoadingState } from "@/components/common/PageStates";
import { Link } from "@/i18n/navigation";
import { useApiErrorMessage } from "@/hooks/useApiErrorMessage";
import { groupForTable, isMergedGuest, ordersForTable } from "@/lib/tables/merge";
import { queryKeys, queryOptionsFor } from "@/lib/query/keys";
import {
  createSplits,
  createTable,
  fetchFloors,
  fetchMergeGroups,
  fetchOrdersByTables,
  fetchSplits,
  linkOrder,
  mergeTables,
  moveTableToFloor,
  settleSplit,
  transferOrder,
  unlinkOrder,
  unmergeTables,
  updateTablePosition,
  updateTableStatus,
  deleteTable,
} from "@/lib/tables/api";
import type { GridPoint } from "@/lib/tables/layout";
import type { CreateSplitsPayload, SettleSplitPayload, TableStatus } from "@/lib/tables/types";
import type { CreateTableInput } from "@/lib/tables/validation";
import { useAuthStore } from "@/store/authStore";

function tableTone(status: string): "ready" | "active" | "pending" | "failed" {
  if (status === "AVAILABLE") return "ready";
  if (status === "RESERVED") return "pending";
  if (status === "CLEANING") return "failed";
  return "active";
}

export default function TablesPage() {
  const t = useTranslations();
  const apiError = useApiErrorMessage();
  const queryClient = useQueryClient();
  const branchId = useAuthStore((state) => state.user?.branchId);
  const [floorId, setFloorId] = useState<string | undefined>();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState("");
  const [error, setError] = useState("");
  const [addTableOpen, setAddTableOpen] = useState(false);

  const floorsQuery = useQuery({
    queryKey: queryKeys.tables.floors(branchId),
    queryFn: () => fetchFloors(branchId),
    ...queryOptionsFor("tables"),
  });
  const floors = floorsQuery.data ?? [];
  // A remembered floor can disappear after a refetch; fall back to a real one.
  const activeFloorId = floorId && floors.some((floor) => floor.id === floorId)
    ? floorId
    : floors[0]?.id;
  const floor = floors.find((candidate) => candidate.id === activeFloorId);
  const tables = useMemo(() => floor?.tables ?? [], [floor]);
  const tableIds = useMemo(() => tables.map((table) => table.id), [tables]);

  const groupsQuery = useQuery({
    queryKey: queryKeys.tables.mergeGroups(activeFloorId),
    queryFn: () => fetchMergeGroups(activeFloorId),
    enabled: !!activeFloorId,
    ...queryOptionsFor("tables"),
  });
  const ordersQuery = useQuery({
    queryKey: queryKeys.tables.byTables(tableIds),
    queryFn: () => fetchOrdersByTables(tableIds),
    enabled: tableIds.length > 0,
    ...queryOptionsFor("tables"),
  });
  const splitsQuery = useQuery({
    queryKey: queryKeys.tables.splits(selectedOrderId),
    queryFn: () => fetchSplits(selectedOrderId),
    enabled: !!selectedOrderId,
    ...queryOptionsFor("tables"),
  });

  const groups = groupsQuery.data ?? [];
  const orders = ordersQuery.data ?? [];
  const selectedTables = useMemo(
    () => tables.filter((table) => selectedIds.includes(table.id)),
    [selectedIds, tables]
  );
  const floorViews = tables.map((table) => {
    const guest = isMergedGuest(groups, table.id);
    const group = groupForTable(groups, table.id);
    return {
      table,
      group,
      displayStatus: guest ? "MERGED" : table.status,
      tableOrders: ordersForTable(orders, groups, table.id),
    };
  });

  const invalidateTables = async () => {
    setError("");
    await queryClient.invalidateQueries({ queryKey: queryKeys.tables.all() });
  };
  const onMutationError = (mutationError: unknown) => setError(apiError(mutationError));

  const moveMutation = useMutation({
    mutationFn: ({ id, point }: { id: string; point: GridPoint }) => updateTablePosition(id, point),
    onSuccess: invalidateTables,
    onError: onMutationError,
  });
  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: TableStatus }) => updateTableStatus(id, status),
    onSuccess: invalidateTables,
    onError: onMutationError,
  });
  const floorMutation = useMutation({
    mutationFn: ({ id, targetFloorId }: { id: string; targetFloorId: string }) => moveTableToFloor(id, targetFloorId),
    onSuccess: invalidateTables,
    onError: onMutationError,
  });
  const createMutation = useMutation({
    mutationFn: (input: CreateTableInput) => createTable(input),
    onSuccess: async () => {
      await invalidateTables();
      setSelectedIds([]);
      setAddTableOpen(false);
    },
    onError: onMutationError,
  });
  const mergeMutation = useMutation({
    mutationFn: ({ tableIds: ids, primaryTableId }: { tableIds: string[]; primaryTableId: string }) =>
      mergeTables({ tableIds: ids, primaryTableId }),
    onSuccess: () => {
      setSelectedIds([]);
      void invalidateTables();
    },
    onError: onMutationError,
  });
  const unmergeMutation = useMutation({
    mutationFn: (groupId: string) => unmergeTables(groupId),
    onSuccess: invalidateTables,
    onError: onMutationError,
  });
  const transferMutation = useMutation({
    mutationFn: ({ orderId, toTableId }: { orderId: string; toTableId: string }) => transferOrder(orderId, toTableId),
    onSuccess: invalidateTables,
    onError: onMutationError,
  });
  const linkMutation = useMutation({
    mutationFn: ({ orderId, tableId }: { orderId: string; tableId: string }) => linkOrder(orderId, tableId),
    onSuccess: invalidateTables,
    onError: onMutationError,
  });
  const unlinkMutation = useMutation({
    mutationFn: (orderId: string) => unlinkOrder(orderId),
    onSuccess: invalidateTables,
    onError: onMutationError,
  });
  const createSplitsMutation = useMutation({
    mutationFn: ({ orderId, payload }: { orderId: string; payload: CreateSplitsPayload }) =>
      createSplits(orderId, payload),
    onSuccess: invalidateTables,
    onError: onMutationError,
  });
  const settleSplitMutation = useMutation({
    mutationFn: ({ orderId, splitId, payload }: { orderId: string; splitId: string; payload: SettleSplitPayload }) =>
      settleSplit(orderId, splitId, payload),
    onSuccess: invalidateTables,
    onError: onMutationError,
  });
  const deleteTableMutation = useMutation({
    mutationFn: (id: string) => deleteTable(id),
    onSuccess: async (_data, id) => {
      setSelectedIds((prev) => prev.filter((selectedId) => selectedId !== id));
      await invalidateTables();
    },
    onError: onMutationError,
  });

  const busy = [
    moveMutation,
    statusMutation,
    floorMutation,
    createMutation,
    mergeMutation,
    unmergeMutation,
    transferMutation,
    linkMutation,
    unlinkMutation,
    createSplitsMutation,
    settleSplitMutation,
    deleteTableMutation,
  ].some((mutation) => mutation.isPending);

  const handleToggleSelect = (tableId: string, additive: boolean) => {
    setSelectedIds((previous) => {
      if (additive) {
        return previous.includes(tableId)
          ? previous.filter((id) => id !== tableId)
          : [...previous, tableId];
      }
      return previous.length === 1 && previous[0] === tableId ? [] : [tableId];
    });
  };

  if (floorsQuery.isLoading) {
    return <LoadingState label={t("common.states.loading")} className="mx-auto max-w-3xl" />;
  }

  return (
    <div className="deck-wrap space-y-4">
      <DeckHead
        eyebrow={t("tables.editor.floor")}
        title={t("tables.title")}
        description={t("tables.subtitle")}
        actions={
          <>
            <Button type="button" asChild variant="outline">
              <Link href="/tables/live">{t("tables.live.open")}</Link>
            </Button>
            <Button
              type="button"
              disabled={!floors.length || busy}
              onClick={() => setAddTableOpen(true)}
            >
              <Plus size={16} aria-hidden="true" />
              {t("tables.addTable")}
            </Button>
          </>
        }
      />

      {floorsQuery.isError ? <ErrorState label={t("common.states.error")} /> : null}
      {error ? <ErrorState label={error} /> : null}

      <div className="deck-workspace">
        <DeckPanel eyebrow={t("tables.title")} title={t("tables.editor.floor")}>
          <DeckSegmented
            label={t("tables.editor.floor")}
            value={activeFloorId ?? ""}
            onChange={(value) => {
              setFloorId(value || undefined);
              setSelectedIds([]);
            }}
            options={floors.map((candidate) => ({ value: candidate.id, label: candidate.name }))}
          />
          <div className="mt-3 flex items-center justify-between gap-2 text-xs text-muted">
            <span className="truncate">{floor?.name ?? t("common.states.empty")}</span>
            <span className="shrink-0 tabular-nums">
              {t("tables.selection.count", { count: selectedTables.length })}
            </span>
          </div>
          {!floors.length ? <DeckEmpty title={t("common.states.empty")} /> : null}
        </DeckPanel>

        <div className="min-w-0 space-y-3">
          <DeckPanel eyebrow={t("tables.editor.gridLabel")} title={floor?.name ?? t("tables.title")}>
            <div className="deck-floor">
              {floorViews.map(({ table, group, displayStatus, tableOrders }) => (
                <button
                  key={table.id}
                  type="button"
                  className="deck-table-object"
                  data-status={displayStatus.toLowerCase()}
                  aria-pressed={selectedIds.includes(table.id)}
                  aria-label={`${t("tables.table", { number: table.number })} — ${t("tables.editor.gridLabel")}`}
                  onClick={(event) => handleToggleSelect(table.id, event.shiftKey || event.ctrlKey || event.metaKey)}
                >
                  <span className="flex items-start justify-between gap-2">
                    <strong className="truncate font-semibold tabular-nums">
                      {t("tables.table", { number: table.number })}
                    </strong>
                    <span className="shrink-0 text-xs text-muted tabular-nums">
                      {t("tables.capacity", { count: table.capacity })}
                    </span>
                  </span>
                  <span className="flex items-end justify-between gap-2">
                    <DeckStatus tone={tableTone(displayStatus)}>
                      {group
                        ? t("tables.merge.mergedInto", { number: tables.find((candidate) => candidate.id === group.primaryTableId)?.number ?? "" })
                        : t(`tables.status.${displayStatus}`)}
                    </DeckStatus>
                    <span className="shrink-0 text-xs text-muted tabular-nums">
                      {t("tables.orders.count", { count: tableOrders.length })}
                    </span>
                  </span>
                </button>
              ))}
            </div>
            {!floor ? <DeckEmpty title={t("common.states.empty")} /> : null}
          </DeckPanel>

          <div className="min-w-0 tables-dense-controls">
            <FloorEditor
              floor={floor}
              groups={groups}
              orders={orders}
              selectedIds={selectedIds}
              busy={busy}
              onToggleSelect={handleToggleSelect}
              onMove={(id, point) => moveMutation.mutate({ id, point })}
              onStatusChange={(id, status) => statusMutation.mutate({ id, status })}
              onDelete={(id) => deleteTableMutation.mutate(id)}
            />
          </div>
        </div>

        <div className="min-w-0 space-y-3">
          <DeckPanel eyebrow={t("tables.title")} title={t("common.labels.table")} flush>
            <div className="overflow-x-auto">
              <table className="deck-ledger">
                <thead>
                  <tr>
                    <th scope="col">{t("common.labels.table")}</th>
                    <th scope="col">{t("common.labels.status")}</th>
                    <th scope="col" className="num">{t("common.labels.items")}</th>
                  </tr>
                </thead>
                <tbody>
                  {floorViews.map(({ table, displayStatus, tableOrders }) => (
                    <tr key={table.id}>
                      <td className="font-semibold tabular-nums">
                        {t("tables.table", { number: table.number })}
                      </td>
                      <td>
                        <DeckStatus tone={tableTone(displayStatus)}>
                          {t(`tables.status.${displayStatus}`)}
                        </DeckStatus>
                      </td>
                      <td className="num">{tableOrders.length}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!floorViews.length ? (
              <div className="p-3">
                <DeckEmpty title={t("common.states.empty")} />
              </div>
            ) : null}
          </DeckPanel>

          <MergeTransferPanel
            tables={tables}
            floors={floors}
            groups={groups}
            orders={orders}
            selectedTables={selectedTables}
            busy={busy}
            onMerge={(ids, primaryTableId) => mergeMutation.mutate({ tableIds: ids, primaryTableId })}
            onUnmerge={(groupId) => unmergeMutation.mutate(groupId)}
            onTransfer={(orderId, toTableId) => transferMutation.mutate({ orderId, toTableId })}
            onLink={(orderId, tableId) => linkMutation.mutate({ orderId, tableId })}
            onUnlink={(orderId) => unlinkMutation.mutate(orderId)}
            onMoveTable={(id, targetFloorId) => floorMutation.mutate({ id, targetFloorId })}
          />

          <SplitBillingPanel
            orders={orders}
            selectedOrderId={selectedOrderId}
            plan={splitsQuery.data ?? null}
            busy={busy}
            onSelectOrder={setSelectedOrderId}
            onCreate={(orderId, payload) => createSplitsMutation.mutate({ orderId, payload })}
            onSettle={(orderId, splitId, payload) => settleSplitMutation.mutate({ orderId, splitId, payload })}
          />
        </div>
      </div>

      {addTableOpen ? (
        <AddTableDialog
          floors={floors}
          activeFloorId={activeFloorId}
          isSaving={createMutation.isPending}
          onCreate={async (input) => {
            await createMutation.mutateAsync(input);
          }}
          onClose={() => setAddTableOpen(false)}
        />
      ) : null}
    </div>
  );
}
