/**
 * Keeps the shell's pending-sync badge in step with the SQLite queue and
 * starts a flush whenever the session reports that the server is reachable.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { haptic } from "@/components/design-system";
import { postCreateOrder } from "@/lib/api/orders";
import { postPayment } from "@/lib/api/payments";
import { useSessionStore } from "@/store/session";
import { sqliteQueueDatabase } from "./db";
import { flushOfflineQueue } from "./worker";

const REFRESH_INTERVAL_MS = 2_000;
const FLUSH_INTERVAL_MS = 10_000;

export interface OfflineQueueSync {
  pending: number;
  syncing: boolean;
  refresh: () => Promise<number>;
  flush: () => Promise<void>;
}

export function useOfflineQueueSync(): OfflineQueueSync {
  const setPendingSync = useSessionStore((state) => state.setPendingSync);
  const online = useSessionStore((state) => state.connectionStatus === "online");
  const [pending, setPending] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const runningRef = useRef(false);

  const refresh = useCallback(async () => {
    const count = await sqliteQueueDatabase.pendingCount();
    setPending(count);
    setPendingSync(count);
    return count;
  }, [setPendingSync]);

  const flush = useCallback(async () => {
    if (runningRef.current || useSessionStore.getState().connectionStatus !== "online") return;
    runningRef.current = true;
    setSyncing(true);
    try {
      await flushOfflineQueue({
        db: sqliteQueueDatabase,
        postOrder: postCreateOrder,
        postPayment,
        isOnline: () => useSessionStore.getState().connectionStatus === "online",
        onEvent: (event) => {
          if (event.type === "synced") haptic("success");
          else if (event.type === "conflict") haptic("error");
        },
      });
    } finally {
      runningRef.current = false;
      setSyncing(false);
      await refresh();
    }
  }, [refresh]);

  useEffect(() => {
    // Defer so state updates never happen synchronously inside the effect.
    void Promise.resolve().then(refresh);
    const timer = setInterval(() => void refresh(), REFRESH_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    if (!online) return;
    void Promise.resolve().then(flush);
    const timer = setInterval(() => void flush(), FLUSH_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [online, flush]);

  return { pending, syncing, refresh, flush };
}

/** Mount once per screen tree; keeps the shell badge live without extra UI. */
export function OfflineQueueBridge() {
  useOfflineQueueSync();
  return null;
}
