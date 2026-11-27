import { useNetworkState } from "expo-network";
import { hasUsableConnection } from "@/lib/networkStatus";

export function useOnlineStatus(): boolean {
  const state = useNetworkState();
  return hasUsableConnection(state);
}
