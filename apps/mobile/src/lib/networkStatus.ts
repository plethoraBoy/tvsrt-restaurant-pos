interface ConnectivityState {
  isConnected?: boolean | null;
  isInternetReachable?: boolean | null;
}

/**
 * LAN-only restaurants often have no WAN internet. A connected interface is
 * enough to try the backend; reachability is proven by the API/health request
 * itself, not by expo-network's internet probe.
 */
export function hasUsableConnection(state: ConnectivityState): boolean {
  return state.isConnected !== false;
}
