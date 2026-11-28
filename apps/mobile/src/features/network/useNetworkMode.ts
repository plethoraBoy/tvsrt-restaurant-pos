import { useNetworkState } from "expo-network";
import {
  NETWORK_STATUS_DETAILS,
  NETWORK_STATUS_LABELS,
  operatingModeForRole,
  resolveNetworkModeStatus,
  type NetworkModeStatus,
  type OperatingMode,
} from "./mode";
import { useSessionStore } from "@/store/session";

export interface NetworkMode {
  mode: OperatingMode;
  status: NetworkModeStatus;
  label: string;
  detail: string;
  restricted: boolean;
}

/** Central network/operating-mode view for the shell and floor staff flows. */
export function useNetworkMode(): NetworkMode {
  const { isConnected } = useNetworkState();
  const role = useSessionStore((state) => state.user?.role ?? null);
  const authenticated = useSessionStore((state) => state.authenticated);
  const connectionStatus = useSessionStore((state) => state.connectionStatus);

  const mode = operatingModeForRole(role);
  const status = resolveNetworkModeStatus({
    mode,
    internetConnected: isConnected !== false,
    authenticated,
    serverOnline: connectionStatus === "online",
    pairingInvalid: connectionStatus === "pairing-invalid",
  });

  return {
    mode,
    status,
    label: NETWORK_STATUS_LABELS[status],
    detail: NETWORK_STATUS_DETAILS[status],
    restricted: mode === "captain" && status !== "connected",
  };
}
