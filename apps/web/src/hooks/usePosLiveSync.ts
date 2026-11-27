"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { socket } from "@/lib/socket";
import { connectRealtime, subscribeRealtime, type RealtimeEvent } from "@/lib/realtime/subscriptions";
import { queryKeys } from "@/lib/query/keys";

const POS_EVENTS: readonly RealtimeEvent[] = [
  "order:new",
  "order:updated",
  "ticket:updated",
  "item:updated",
];

export type PosSyncState = "connecting" | "online" | "offline";

/**
 * Keeps POS lists aligned with the kitchen and order streams. The socket is a
 * shared singleton owned by the shell; this hook only subscribes and reports
 * its real connection state.
 */
export function usePosLiveSync(branchId?: string): PosSyncState {
  const queryClient = useQueryClient();
  const [state, setState] = useState<PosSyncState>("connecting");

  useEffect(() => {
    const update = () => {
      setState(navigator.onLine && socket.connected ? "online" : "offline");
    };
    const refreshOperations = () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.orders.all() });
      void queryClient.invalidateQueries({ queryKey: queryKeys.reports.all() });
      void queryClient.invalidateQueries({ queryKey: queryKeys.kitchen.all() });
      update();
    };

    connectRealtime(branchId);
    const unsubscribe = subscribeRealtime(POS_EVENTS, refreshOperations);
    socket.on("connect", refreshOperations);
    socket.on("disconnect", update);
    socket.on("connect_error", update);
    window.addEventListener("online", refreshOperations);
    window.addEventListener("offline", update);
    update();

    return () => {
      unsubscribe();
      socket.off("connect", refreshOperations);
      socket.off("disconnect", update);
      socket.off("connect_error", update);
      window.removeEventListener("online", refreshOperations);
      window.removeEventListener("offline", update);
    };
  }, [branchId, queryClient]);

  return state;
}
