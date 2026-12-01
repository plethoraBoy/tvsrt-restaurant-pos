"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button, Dialog, DialogContent, DialogHeader, DialogTitle } from "@restaurant-pos/ui";
import { Plus } from "lucide-react";
import { DeckHead } from "@/components/deck";
import { ErrorState, LoadingState } from "@/components/common/PageStates";
import { ConfirmationDialog } from "@/components/common/ConfirmationDialog";
import AddTableDialog from "@/components/tables/AddTableDialog";
import FloorEditor from "@/components/tables/FloorEditor";
import { FloorLegend, FloorStats, FloorTabs } from "@/components/tables/FloorToolbar";
import { Link } from "@/i18n/navigation";
import { useApiErrorMessage } from "@/hooks/useApiErrorMessage";
import { queryKeys, queryOptionsFor } from "@/lib/query/keys";
import {
  createFloor,
  createTable,
  deleteFloor,
  deleteTable,
  fetchFloors,
  fetchMergeGroups,
  fetchOrdersByTables,
  updateTable,
  updateTablePosition,
  updateTableStatus,
} from "@/lib/tables/api";
import { countFloorTones, floorToneForState, liveStateForTable } from "@/lib/tables/live";
import { ordersForTable } from "@/lib/tables/merge";
import type { GridPoint } from "@/lib/tables/layout";
import type { MergeGroup, OrderSummary, TableStatus } from "@/lib/tables/types";
import { useAuthStore } from "@/store/authStore";

export default function TablesPage() {
  const t = useTranslations();
  const apiError = useApiErrorMessage();
  const queryClient = useQueryClient();
  const branchId = useAuthStore((state) => state.user?.branchId);
  const [floorId, setFloorId] = useState<string | undefined>();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [addTableOpen, setAddTableOpen] = useState(false);
  const [addFloorOpen, setAddFloorOpen] = useState(false);
  const [floorName, setFloorName] = useState("");
  const [pendingDeleteFloor, setPendingDeleteFloor] = useState(false);

  const floorsQuery = useQuery({
    queryKey: queryKeys.tables.floors(branchId),
    queryFn: () => fetchFloors(branchId),
    ...queryOptionsFor("tables"),
  });
  const floors = useMemo(() => floorsQuery.data ?? [], [floorsQuery.data]);
  const activeFloorId = floorId && floors.some((floor) => floor.id === floorId)
    ? floorId
    : floors[0]?.id;
  const floor = floors.find((candidate) => candidate.id === activeFloorId);
  const tables = useMemo(() => floor?.tables ?? [], [floor]);

  const groupsQuery = useQuery<MergeGroup[]>({
    queryKey: queryKeys.tables.mergeGroups(activeFloorId),
    queryFn: () => fetchMergeGroups(activeFloorId),
    enabled: Boolean(activeFloorId),
    ...queryOptionsFor("tables"),
  });
  const groups = useMemo(() => groupsQuery.data ?? [], [groupsQuery.data]);

  const tableIds = useMemo(() => tables.map((table) => table.id), [tables]);
  const ordersQuery = useQuery({
    queryKey: queryKeys.tables.byTables(tableIds),
    queryFn: () => fetchOrdersByTables(tableIds),
    enabled: tableIds.length > 0,
    ...queryOptionsFor("tables"),
  });
  const orders = useMemo<OrderSummary[]>(() => ordersQuery.data ?? [], [ordersQuery.data]);
  const ordersByTable = useMemo(() => {
    const map = new Map<string, OrderSummary[]>();
    for (const table of tables) {
      map.set(table.id, ordersForTable(orders, groups, table.id));
    }
    return map;
  }, [tables, orders, groups]);
  const counts = useMemo(
    () =>
      countFloorTones(tables, (table) =>
        floorToneForState(liveStateForTable(table, ordersByTable.get(table.id) ?? [])),
      ),
    [tables, ordersByTable],
  );
  const seats = useMemo(
    () => tables.reduce((sum, table) => sum + table.capacity, 0),
    [tables],
  );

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
  // rotate handled inline via updateTable + invalidateTables above
  const createMutation = useMutation({
    mutationFn: (input: Parameters<typeof createTable>[0]) => createTable(input),
    onSuccess: async () => {
      await invalidateTables();
      setSelectedIds([]);
      setAddTableOpen(false);
    },
    onError: onMutationError,
  });
  const createFloorMutation = useMutation({
    mutationFn: (name: string) => createFloor({ name, branchId }),
    onSuccess: async (created) => {
      setFloorId(created.id);
      setFloorName("");
      setAddFloorOpen(false);
      await invalidateTables();
    },
    onError: onMutationError,
  });
  const deleteFloorMutation = useMutation({
    mutationFn: (id: string) => deleteFloor(id),
    onSuccess: async () => {
      setFloorId(undefined);
      setSelectedIds([]);
      setPendingDeleteFloor(false);
      await invalidateTables();
    },
    onError: onMutationError,
  });
  const deleteTableMutation = useMutation({
    mutationFn: (id: string) => deleteTable(id),
    onSuccess: async (_data, id) => {
      setSelectedIds((previous) => previous.filter((selectedId) => selectedId !== id));
      await invalidateTables();
    },
    onError: onMutationError,
  });

  const busy = [
    moveMutation,
    statusMutation,
    createMutation,
    createFloorMutation,
    deleteFloorMutation,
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
    <div className="space-y-4">
      <DeckHead
        title={t("tables.title")}
        description={t("tables.subtitle")}
        actions={
          <>
            <Button type="button" asChild variant="outline">
              <Link href="/tables/live">{t("tables.live.open")}</Link>
            </Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setAddFloorOpen(true)}>
              <Plus size={16} aria-hidden /> {t("tables.addFloor")}
            </Button>
            <Button
              type="button"
              disabled={!floors.length || busy}
              onClick={() => setAddTableOpen(true)}
            >
              <Plus size={16} aria-hidden /> {t("tables.addTable")}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!activeFloorId || busy}
              className="text-danger hover:border-danger/40 hover:bg-danger-bg"
              onClick={() => setPendingDeleteFloor(true)}
            >
              {t("common.actions.delete")} {t("tables.editor.floor")}
            </Button>
          </>
        }
      />

      {floorsQuery.isError ? <ErrorState label={t("common.states.error")} /> : null}
      {error ? <ErrorState label={error} /> : null}

      <div className="flex flex-col gap-2 rounded-[var(--radius-lg)] border border-line bg-card px-3 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <FloorTabs
            floors={floors}
            value={activeFloorId}
            onChange={(value) => {
              setFloorId(value || undefined);
              setSelectedIds([]);
            }}
          />
          <FloorStats tables={tables.length} seats={seats} />
        </div>
        <FloorLegend counts={counts} />
      </div>

      <FloorEditor
        floor={floor}
        groups={groups}
        orders={orders}
        selectedIds={selectedIds}
        busy={busy}
        onToggleSelect={handleToggleSelect}
        onMove={(id, point) => moveMutation.mutate({ id, point })}
        onStatusChange={(id, status) => statusMutation.mutate({ id, status })}
        onRotate={async (id) => {
          const table = tables.find((candidate) => candidate.id === id);
          if (!table) return;
          try {
            await updateTable(table.id, {
              number: table.number,
              capacity: table.capacity,
              posX: table.posX,
              posY: table.posY,
              shape: table.shape === "rectangle-vertical" ? "rectangle" : table.shape === "rectangle" ? "rectangle-vertical" : table.shape,
            });
            await invalidateTables();
          } catch (cause) {
            onMutationError(cause);
          }
        }}
        onDelete={(id) => deleteTableMutation.mutate(id)}
      />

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

      <Dialog open={addFloorOpen} onOpenChange={setAddFloorOpen}>
        <DialogContent closeLabel={t("common.actions.close")}>
          <DialogHeader>
            <DialogTitle>{t("tables.addFloor")}</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (floorName.trim()) createFloorMutation.mutate(floorName.trim());
            }}
          >
            <div>
              <label htmlFor="floor-name" className="mb-1 block text-caption font-medium">
                {t("tables.editor.floor")}
              </label>
              <input
                id="floor-name"
                className="control-input h-10 w-full px-3 text-sm"
                value={floorName}
                onChange={(event) => setFloorName(event.target.value)}
                autoFocus
                required
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setAddFloorOpen(false)}>
                {t("common.actions.cancel")}
              </Button>
              <Button type="submit" disabled={!floorName.trim() || createFloorMutation.isPending}>
                {t("tables.addFloor")}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmationDialog
        open={pendingDeleteFloor}
        onOpenChange={setPendingDeleteFloor}
        onConfirm={() => {
          if (activeFloorId) deleteFloorMutation.mutate(activeFloorId);
        }}
        title={`${t("common.actions.delete")} ${t("tables.editor.floor")}?`}
        recordName={floor?.name ?? ""}
        recordId={activeFloorId ?? "—"}
        module={t("tables.title")}
        level="critical"
        impactWarning={t("tables.deleteFloorWarning")}
        confirmLabel={t("common.actions.delete")}
        cancelLabel={t("common.actions.cancel")}
        closeLabel={t("common.actions.close")}
        loading={deleteFloorMutation.isPending}
      />
    </div>
  );
}
