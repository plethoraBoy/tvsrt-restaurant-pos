export type OperatingMode = "admin" | "captain";

export type NetworkModeStatus =
  | "connected"
  | "network-required"
  | "server-unavailable"
  | "session-expired";

const ADMIN_ROLES = new Set([
  "superadmin",
  "restaurantowner",
  "branchmanager",
  "accountant",
  "admin",
  "manager",
]);

const FLOOR_ROLES = new Set(["waiter", "captain", "kitchenstaff", "cashier"]);

export function normalizeRole(role: string | null | undefined): string {
  return (role ?? "").toLowerCase().replace(/[\s_-]+/g, "");
}

/** Unknown roles fail closed into the restricted floor-staff mode. */
export function operatingModeForRole(role: string | null | undefined): OperatingMode {
  const key = normalizeRole(role);
  if (ADMIN_ROLES.has(key)) return "admin";
  if (FLOOR_ROLES.has(key)) return "captain";
  return "captain";
}

export interface NetworkModeInput {
  mode: OperatingMode;
  internetConnected: boolean;
  authenticated: boolean;
  serverOnline: boolean;
  pairingInvalid?: boolean;
}

export function resolveNetworkModeStatus(input: NetworkModeInput): NetworkModeStatus {
  if (!input.authenticated || input.pairingInvalid) return "session-expired";
  if (!input.internetConnected) {
    return input.mode === "captain" ? "network-required" : "server-unavailable";
  }
  if (!input.serverOnline) {
    return input.mode === "captain" ? "network-required" : "server-unavailable";
  }
  return "connected";
}

export const NETWORK_STATUS_LABELS: Record<NetworkModeStatus, string> = {
  connected: "Connected to Restaurant Server",
  "network-required": "Restaurant Network Required",
  "server-unavailable": "Server Unavailable. Contact Administrator",
  "session-expired": "Session Expired. Login Again",
};

export const NETWORK_STATUS_DETAILS: Record<NetworkModeStatus, string> = {
  connected: "Operations are synchronized with the restaurant server.",
  "network-required":
    "Connect to the authorized restaurant Wi-Fi to continue taking orders. New orders are blocked until the server confirms access.",
  "server-unavailable": "The server cannot be reached. Contact your administrator.",
  "session-expired": "Sign in again to continue.",
};
