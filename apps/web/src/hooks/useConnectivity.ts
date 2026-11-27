"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  EMPTY_QUEUE_SNAPSHOT,
  getQueueSnapshot,
  subscribeQueue,
  type QueueSnapshot,
} from "@/lib/offlineQueue";

export type ConnectivityState = "online" | "offline" | "syncing" | "sync-failed";

/**
 * Derives the shell indicator from real browser connectivity and the offline
 * queue state instead of a hard-coded "online" dot. Subscribing does not start
 * a sync loop; the app-wide lease lives in Providers and SyncStatus only
 * leases the same engine while its panel is mounted.
 */
export function useConnectivity(): { state: ConnectivityState; snapshot: QueueSnapshot } {
  const subscribe = useCallback(
    (listener: () => void) => subscribeQueue(listener),
    [],
  );
  const getServerSnapshot = useCallback(() => EMPTY_QUEUE_SNAPSHOT, []);
  const snapshot = useSyncExternalStore(subscribe, getQueueSnapshot, getServerSnapshot);

  const state: ConnectivityState = !snapshot.online
    ? "offline"
    : snapshot.status === "syncing"
      ? "syncing"
      : snapshot.status === "failed" || snapshot.status === "conflict"
        ? "sync-failed"
        : "online";

  return { state, snapshot };
}
