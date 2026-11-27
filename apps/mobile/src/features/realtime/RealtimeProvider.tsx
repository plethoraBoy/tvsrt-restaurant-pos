import { useQueryClient } from "@tanstack/react-query";
import { useEffect, type ReactNode } from "react";
import { usePreferencesStore } from "@/stores/preferences";
import { useSessionStore } from "@/store/session";
import { connectMobileSocket, disconnectMobileSocket, getMobileSocket } from "./socket";

/**
 * Consumes the backend's existing Socket.IO events and invalidates the exact
 * TanStack Query caches they affect. No server data is copied into Zustand.
 */
export function RealtimeProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const authenticated = useSessionStore((state) => state.authenticated);
  const serverUrl = useSessionStore((state) => state.serverUrl);
  const branchId = usePreferencesStore((state) => state.branchId);

  useEffect(() => {
    if (!authenticated || !serverUrl) {
      disconnectMobileSocket();
      return;
    }

    const socket = connectMobileSocket(branchId);

    const invalidateGroup = (prefixes: readonly string[][]) => {
      for (const queryKey of prefixes) {
        void queryClient.invalidateQueries({ queryKey });
      }
    };

    const onOrder = () =>
      invalidateGroup([["orders"], ["dashboard"], ["reports"], ["pos", "reports"]]);
    const onTicket = () => invalidateGroup([["kitchen"], ["dashboard"]]);
    const onItem = () => invalidateGroup([["menu-items"], ["categories"], ["inventory"]]);

    socket.on("order:new", onOrder);
    socket.on("order:updated", onOrder);
    socket.on("ticket:updated", onTicket);
    socket.on("item:updated", onItem);

    return () => {
      socket.off("order:new", onOrder);
      socket.off("order:updated", onOrder);
      socket.off("ticket:updated", onTicket);
      socket.off("item:updated", onItem);
      if (getMobileSocket() === socket) disconnectMobileSocket();
    };
  }, [authenticated, branchId, queryClient, serverUrl]);

  return <>{children}</>;
}
