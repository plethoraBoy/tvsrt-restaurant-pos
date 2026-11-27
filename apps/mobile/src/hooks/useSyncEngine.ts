import { nextSyncStatus } from "@restaurant-pos/business-logic";
import { SYNC_CONFIG } from "@restaurant-pos/shared";
import { useCallback, useEffect } from "react";
import { resolveErrorKey } from "@/lib/messages";
import { OFFLINE_OPERATION_LABEL_KEYS } from "@/lib/offlineMessages";
import { queryClient as appQueryClient } from "@/lib/queryClient";
import { classifySyncFailure } from "@/lib/syncErrors";
import { dispatchOfflineOperation } from "@/lib/syncDispatcher";
import { useLocalOrdersStore } from "@/stores/localOrders";
import { useNotificationStore } from "@/stores/notifications";
import { useOfflineStore } from "@/stores/offline";
import { useOnlineStatus } from "./useOnlineStatus";

export interface SyncEngine {
  syncNow: () => Promise<void>;
  /** Re-queues exhausted operations and terminal conflicts after operator review. */
  retryFailed: () => Promise<void>;
  pending: number;
  failed: number;
  conflicts: number;
  syncing: boolean;
}

export function useSyncEngine(): SyncEngine {
  const syncing = useOfflineStore((state) => state.syncing);
  const failed = useOfflineStore(
    (state) => state.operations.filter((operation) => operation.status === "FAILED").length,
  );
  const conflicts = useOfflineStore(
    (state) => state.operations.filter((operation) => operation.status === "CONFLICT").length,
  );
  const pending = useOfflineStore(
    (state) => state.operations.filter((operation) => operation.status === "PENDING").length,
  );
  const online = useOnlineStatus();

  const retryFailed = useCallback(async () => {
    await useOfflineStore.getState().retryFailed();
  }, []);

  const syncNow = useCallback(async () => {
    const store = useOfflineStore.getState();
    if (!online || store.syncing) return;

    // CONFLICT/FAILED are terminal until a human explicitly resets them.
    const queue = store.operations
      .filter((operation) => operation.status === "PENDING")
      .slice(0, SYNC_CONFIG.batchSize);
    if (queue.length === 0) return;

    store.setSyncing(true);
    try {
      for (const operation of queue) {
        const operationKey =
          OFFLINE_OPERATION_LABEL_KEYS[operation.type] ?? "syncStatus.status.pending";
        try {
          await dispatchOfflineOperation(operation, {
            onKeyResolved: (idempotencyKey) =>
              useOfflineStore.getState().patch(operation.id, { idempotencyKey }),
          });
          await useOfflineStore.getState().remove(operation.id);
          if (operation.type === "CREATE_ORDER") {
            const payload = operation.payload as { id?: string };
            const localOrderId = payload.id ?? operation.idempotencyKey;
            await useLocalOrdersStore.getState().markSynced(localOrderId);
          }
          await useNotificationStore.getState().add({
            titleKey: "notifications.syncComplete",
            bodyKey: operationKey,
            kind: "sync",
          });
        } catch (error) {
          const attempts = operation.attempts + 1;
          const errorKey = resolveErrorKey(error, "api.errors.internal");
          const terminal = classifySyncFailure(error) === "terminal";
          await useOfflineStore.getState().patch(operation.id, {
            attempts,
            status: terminal ? "CONFLICT" : nextSyncStatus(attempts, SYNC_CONFIG.maxAttempts),
            lastError: errorKey,
          });
          if (terminal || attempts >= SYNC_CONFIG.maxAttempts) {
            await useNotificationStore.getState().add({
              titleKey: terminal ? "offline.conflict" : "notifications.syncFailed",
              bodySegments: [{ key: operationKey }, { key: errorKey }],
              kind: "sync",
            });
          }
        }
      }
      await appQueryClient.invalidateQueries();
    } finally {
      useOfflineStore.getState().setSyncing(false);
    }
  }, [online]);

  useEffect(() => {
    if (online && pending > 0 && !syncing) void syncNow();
  }, [online, pending, syncing, syncNow]);

  return { syncNow, retryFailed, pending, failed, conflicts, syncing };
}
