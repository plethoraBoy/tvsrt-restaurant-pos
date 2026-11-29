"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button, Dialog, DialogContent, DialogHeader, DialogTitle } from "@restaurant-pos/ui";
import { Plus } from "lucide-react";
import { DeckHead, DeckPanel, DeckSegmented } from "@/components/deck";
import { ErrorState, LoadingState } from "@/components/common/PageStates";
import AddTableDialog from "@/components/tables/AddTableDialog";
import FloorEditor from "@/components/tables/FloorEditor";
import { Link } from "@/i18n/navigation";
import { useApiErrorMessage } from "@/hooks/useApiErrorMessage";
import { queryKeys, queryOptionsFor } from "@/lib/query/keys";
import {
  createFloor,
  createTable,
  deleteTable,
  fetchFloors,
  moveTableToFloor,
  updateTablePosition,
  updateTableStatus,
} from "@/lib/tables/api";
import type { GridPoint } from "@/lib/tables/layout";
import type { TableStatus } from "@/lib/tables/types";
import type { CreateTableInput } from "@/lib/tables/validation";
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

  const floorsQuery = useQuery({
    queryKey: queryKeys.tables.floors(branchId),
    queryFn: () => fetchFloors(branchId),
    ...queryOptionsFor("tables"),
  });
  const floors = floorsQuery.data ?? [];
  const activeFloorId = floorId && floors.some((floor) => floor.id === floorId)
    ? floorId
    : floors[0]?.id;
  const floor = floors.find((candidate) => candidate.id === activeFloorId);
  const tables = useMemo(() => floor?.tables ?? [], [floor]);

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
    floorMutation,
    createMutation,
    createFloorMutation,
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
          </>
        }
      />

      {floorsQuery.isError ? <ErrorState label={t("common.states.error")} /> : null}
      {error ? <ErrorState label={error} /> : null}

      <div className="deck-workspace">
        <DeckPanel title={t("tables.editor.floor")}>
          <DeckSegmented
            label={t("tables.editor.floor")}
            value={activeFloorId ?? ""}
            onChange={(value) => {
              setFloorId(value || undefined);
              setSelectedIds([]);
            }}
            options={floors.map((candidate) => ({ value: candidate.id, label: candidate.name }))}
          />
          <p className="mt-3 truncate text-xs text-muted">{floor?.name ?? t("common.states.empty")}</p>
          {!floors.length ? <p className="mt-3 text-sm text-muted">{t("common.states.empty")}</p> : null}
        </DeckPanel>

        <div className="min-w-0 space-y-3 tables-dense-controls">
          <FloorEditor
            floor={floor}
            groups={[]}
            orders={[]}
            selectedIds={selectedIds}
            busy={busy}
            onToggleSelect={handleToggleSelect}
            onMove={(id, point) => moveMutation.mutate({ id, point })}
            onStatusChange={(id, status) => statusMutation.mutate({ id, status })}
            onDelete={(id) => deleteTableMutation.mutate(id)}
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
    </div>
  );
}
