import type { QueryClient } from "@tanstack/react-query";
import axios from "axios";
import { socket } from "@/lib/socket";
import { useAuthStore } from "@/store/authStore";
import { useCartStore } from "@/store/cartStore";
import { useNavigationStore } from "@/store/navigationStore";
import { usePosLayoutStore } from "@/lib/pos/layoutStore";
import { clearRealtimeSubscriptions } from "@/lib/realtime/subscriptions";

/** Invalidate the server-side refresh family; failures never block local cleanup. */
export async function revokeRefreshToken(refreshToken: string | null | undefined): Promise<void> {
  if (!refreshToken) return;
  try {
    await axios.post("/api/auth/logout", { refreshToken }, { timeout: 5000 });
  } catch {
    // The local session is still cleared by the caller.
  }
}

/**
 * Complete logout for E1-owned flows: revoke the persisted session, disconnect
 * authenticated realtime subscriptions, clear user state and optional query
 * cache. AppLayout's sign-out button still needs to call this helper (tracked
 * as a residual integration item in the E1 result document).
 */
export async function performLogout(queryClient?: Pick<QueryClient, "clear">): Promise<void> {
  const refreshToken = useAuthStore.getState().refreshToken;
  try {
    socket.disconnect();
  } catch {
    // Realtime cleanup is best-effort and must not retain the local session.
  }

  // Clear the local session before awaiting the network: a slow/offline
  // revocation must never leave a signed-in shell behind.
  useAuthStore.getState().reset();
  useCartStore.getState().reset();
  useNavigationStore.getState().reset();
  usePosLayoutStore.getState().reset();
  clearRealtimeSubscriptions();
  queryClient?.clear();
  await revokeRefreshToken(refreshToken);
}
