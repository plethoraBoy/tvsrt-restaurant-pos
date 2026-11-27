"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { socket } from "@/lib/socket";
import { connectRealtime, subscribeRealtime, type RealtimeEvent } from "@/lib/realtime/subscriptions";
import { queryKeys } from "@/lib/query/keys";

const KITCHEN_EVENTS: readonly RealtimeEvent[] = [
  "order:new",
  "order:updated",
  "ticket:updated",
];

export function useKitchenLiveSync(branchId?: string): boolean {
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(() => socket.connected);

  useEffect(() => {
    const handleConnect = () => {
      setConnected(true);
      connectRealtime(branchId);
    };
    const handleDisconnect = () => setConnected(false);
    const invalidate = () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.kitchen.all() });
    };

    const unsubscribe = subscribeRealtime(KITCHEN_EVENTS, invalidate);
    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);

    connectRealtime(branchId);

    return () => {
      unsubscribe();
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
    };
  }, [branchId, queryClient]);

  return connected;
}
