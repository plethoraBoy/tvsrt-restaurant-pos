/** Source: apps/web/src/app/[locale]/(app)/tables/page.tsx and packages/validation/src/index.ts. */

import { createOfflineOperation } from "@restaurant-pos/business-logic";
import { API_ROUTES } from "@restaurant-pos/configuration";
import type { TableStatus } from "@restaurant-pos/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { friendlyApiMessage } from "@/lib/api/errors";
import { posApi, posRequest } from "@/lib/api/client";
import { ACTION_PERMISSIONS } from "@/lib/access";
import { classifySyncFailure } from "@/lib/syncErrors";
import { useAccess } from "@/providers/AccessProvider";
import { useFloors, useUpdateTableStatus } from "@/hooks/useApiQueries";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { usePosOrders } from "@/features/orders/hooks";
import { useNotificationStore } from "@/stores/notifications";
import { useOfflineStore } from "@/stores/offline";

type PendingStatuses = Partial<Record<string, TableStatus>>;

export interface TableMutationInput {
  tableIds: string[];
  primaryTableId?: string;
}

/** Live floors, open orders and permission-gated table actions. */
export function useTablesScreenData() {
  const queryClient = useQueryClient();
  const { can } = useAccess();
  const canManage = can(ACTION_PERMISSIONS.manageTables);
  const online = useOnlineStatus();
  const floors = useFloors();
  const orders = usePosOrders({ status: "ALL", search: "" });
  const updateStatus = useUpdateTableStatus();
  const [pendingStatuses, setPendingStatuses] = useState<PendingStatuses>({});
  const [actionError, setActionError] = useState<string | null>(null);

  const invalidate = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["floors"] });
    void queryClient.invalidateQueries({ queryKey: ["pos", "orders"] });
  }, [queryClient]);

  // Clear an optimistic status as soon as the query reflects the confirmed
  // value. Deferring the cleanup avoids a cascading render inside the effect.
  useEffect(() => {
    const ids = Object.keys(pendingStatuses);
    if (!ids.length || !floors.data) return;
    const confirmed = new Set<string>();
    for (const floor of floors.data) {
      for (const table of floor.tables ?? []) {
        if (pendingStatuses[table.id] === table.status) confirmed.add(table.id);
      }
    }
    if (!confirmed.size) return;
    queueMicrotask(() => {
      setPendingStatuses((current) => {
        const next = { ...current };
        for (const id of confirmed) delete next[id];
        return next;
      });
    });
  }, [floors.data, pendingStatuses]);

  const clearPending = useCallback((tableId: string) => {
    setPendingStatuses((current) => {
      if (!(tableId in current)) return current;
      const next = { ...current };
      delete next[tableId];
      return next;
    });
  }, []);

  /**
   * Ported from the deleted legacy tables route: optimistic override, terminal
   * 4xx rejection without replay, retryable/offline queueing with idempotency
   * key, and a best-effort persisted notification.
   */
  const changeStatus = useCallback(
    async (tableId: string, status: TableStatus) => {
      if (!canManage) return;
      setPendingStatuses((current) => ({ ...current, [tableId]: status }));
      setActionError(null);

      let synced = false;
      if (online) {
        try {
          await updateStatus.mutateAsync({ tableId, status });
          synced = true;
        } catch (error) {
          if (classifySyncFailure(error) === "terminal") {
            clearPending(tableId);
            setActionError(friendlyApiMessage(error));
            return;
          }
          // Transport/5xx failures stay visible and are queued below.
        }
      }

      if (synced) {
        clearPending(tableId);
        void floors.refetch();
        return;
      }

      try {
        await useOfflineStore.getState().enqueue(
          createOfflineOperation({ type: "UPDATE_TABLE", payload: { tableId, status } }),
        );
      } catch {
        clearPending(tableId);
        setActionError("Could not save the change offline. Try again.");
        return;
      }
      try {
        await useNotificationStore.getState().add({
          titleKey: "tables.title",
          bodySegments: [{ key: `tables.status.${status}` }, { key: "common.states.offline" }],
          kind: "info",
        });
      } catch {
        // The status change is durable; a failed notification is not fatal.
      }
    },
    [canManage, clearPending, floors, online, updateStatus],
  );

  const mergeTables = useMutation({
    mutationFn: ({ tableIds, primaryTableId }: TableMutationInput) =>
      posRequest(() =>
        posApi.post(`${API_ROUTES.floors}/tables/merge`, { tableIds, primaryTableId }),
      ),
    onSuccess: invalidate,
  });

  const transferOrder = useMutation({
    mutationFn: ({ orderId, tableId }: { orderId: string; tableId: string }) =>
      posRequest(() => posApi.post(`${API_ROUTES.orders}/${orderId}/transfer-table`, { tableId })),
    onSuccess: invalidate,
  });

  const linkOrder = useMutation({
    mutationFn: ({ orderId, tableId }: { orderId: string; tableId: string }) =>
      posRequest(() => posApi.post(`${API_ROUTES.orders}/${orderId}/link-table`, { tableId })),
    onSuccess: invalidate,
  });

  const allTables = useMemo(
    () => (floors.data ?? []).flatMap((floor) => floor.tables ?? []),
    [floors.data],
  );

  return {
    canManage,
    online,
    floors,
    orders,
    allTables,
    pendingStatuses,
    actionError,
    setActionError,
    changeStatus,
    mergeTables,
    transferOrder,
    linkOrder,
  };
}
